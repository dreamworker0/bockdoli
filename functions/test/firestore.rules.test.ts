/**
 * firestore.rules 권한 매트릭스 — 멀티테넌트 격리·권한 상승 차단·공유 링크·신청자 URL 검증
 */
import { getFirestore as getAdminDb, Timestamp as AdminTimestamp } from "firebase-admin/firestore";
import {
    addDoc, collection, deleteDoc, doc, getDoc, getDocs, setDoc, Timestamp, updateDoc,
} from "firebase/firestore";
import {
    SYSTEM_ADMIN_EMAIL, cleanupClients, clearEmulators, clientFor, type TestUser, expectAllowed, expectDenied,
} from "./helpers";

const adminA = { uid: "adminA", email: "admina@example.com" };
const empA = { uid: "empA", email: "empa@example.com" };
const empA2 = { uid: "empA2", email: "empa2@example.com" };
const adminB = { uid: "adminB", email: "adminb@example.com" };
const applicantP: TestUser = { uid: "applicantP", provider: "anonymous" };
const stranger = { uid: "stranger", email: "stranger@example.com" };

const validImageUrl = (orgId: string, ext = "jpg") =>
    `https://firebasestorage.googleapis.com/v0/b/bockdoli.firebasestorage.app/o/organizations%2F${orgId}%2FuniqueNumberImage.${ext}?alt=media&token=abc`;

async function seed(): Promise<void> {
    const db = getAdminDb();
    const now = Date.now();
    await Promise.all([
        db.doc("organizations/orgA").set({ name: "A복지관", status: "approved", inviteCode: "ABC234" }),
        db.doc("organizations/orgB").set({ name: "B복지관", status: "approved", inviteCode: "XYZ789" }),
        db.doc("organizations/orgP").set({ name: "신청기관", status: "pending", applicantUid: "applicantP", uniqueNumberImageUrl: "" }),
        db.doc("organizations/orgR").set({ name: "반려기관", status: "rejected", applicantUid: "applicantP", uniqueNumberImageUrl: "" }),
        db.doc("users/adminA").set({ role: "admin", organizationId: "orgA", email: adminA.email, name: "관리자A" }),
        db.doc("users/empA").set({ role: "employee", organizationId: "orgA", email: empA.email, name: "직원A" }),
        db.doc("users/empA2").set({ role: "employee", organizationId: "orgA", email: empA2.email, name: "직원A2" }),
        db.doc("users/adminB").set({ role: "admin", organizationId: "orgB", email: adminB.email, name: "관리자B" }),
        db.doc("organizations/orgB/employees/e1").set({ name: "B직원" }),
        db.doc("organizations/orgB/teams/t1").set({ name: "B팀" }),
        db.doc("organizations/orgB/teams/t1/rosters/2026-11").set({ employees: [] }),
        db.doc("organizations/orgA/requests/r1").set({ createdBy: "empA", status: "pending", type: "overtime", employeeId: "e1", teamId: "t1" }),
        db.doc("organizations/orgA/requests/r2").set({ createdBy: "empA", status: "approved", type: "overtime", employeeId: "e1", teamId: "t1" }),
        db.doc("organizations/orgA/requests/r3").set({ createdBy: "empA2", status: "pending", type: "overtime", employeeId: "e2", teamId: "t1" }),
        db.doc("sharedLinks/valid").set({ orgId: "orgA", expiresAt: AdminTimestamp.fromMillis(now + 86_400_000), roster: [] }),
        db.doc("sharedLinks/expired").set({ orgId: "orgA", expiresAt: AdminTimestamp.fromMillis(now - 1000), roster: [] }),
        db.doc("sharedLinks/legacy").set({ orgId: "orgA", roster: [] }),
        db.doc("notifications/n1").set({ targetUid: "empA", title: "t", organizationId: "orgA" }),
    ]);
}

beforeEach(async () => {
    await clearEmulators();
    await seed();
});

afterEach(async () => {
    await cleanupClients();
});

describe("users — 권한 상승·기관 이동 차단", () => {
    it("일반 사용자는 자기 users 문서를 admin으로 직접 만들 수 없다", async () => {
        const { db } = clientFor({ uid: "newbie", email: "newbie@example.com" });
        await expectDenied(setDoc(doc(db, "users/newbie"), { role: "admin", organizationId: "orgA" }));
    });

    it("시스템 관리자(검증된 이메일)는 자기 문서를 부트스트랩할 수 있다", async () => {
        const { db } = clientFor({ uid: "sys", email: SYSTEM_ADMIN_EMAIL, emailVerified: true });
        await expectAllowed(setDoc(doc(db, "users/sys"), { role: "superAdmin", email: SYSTEM_ADMIN_EMAIL }));
    });

    it("이메일 미검증 시스템 관리자 주소로는 부트스트랩할 수 없다", async () => {
        const { db } = clientFor({ uid: "fake", email: SYSTEM_ADMIN_EMAIL, emailVerified: false });
        await expectDenied(setDoc(doc(db, "users/fake"), { role: "superAdmin" }));
    });

    it("본인은 role·organizationId를 바꿀 수 없고 이름은 바꿀 수 있다", async () => {
        const { db } = clientFor(empA);
        await expectDenied(updateDoc(doc(db, "users/empA"), { role: "admin" }));
        await expectDenied(updateDoc(doc(db, "users/empA"), { organizationId: "orgB" }));
        await expectAllowed(updateDoc(doc(db, "users/empA"), { name: "새이름" }));
    });

    it("기관 관리자는 구성원을 다른 기관으로 옮기거나 superAdmin으로 만들 수 없다", async () => {
        const { db } = clientFor(adminA);
        await expectDenied(updateDoc(doc(db, "users/empA"), { organizationId: "orgB" }));
        await expectDenied(updateDoc(doc(db, "users/empA"), { role: "superAdmin" }));
        await expectAllowed(updateDoc(doc(db, "users/empA"), { role: "admin" }));
    });

    it("다른 기관 관리자는 구성원 문서를 읽거나 고칠 수 없다", async () => {
        const { db } = clientFor(adminB);
        await expectDenied(getDoc(doc(db, "users/empA")));
        await expectDenied(updateDoc(doc(db, "users/empA"), { name: "x" }));
    });
});

describe("organizations — 생성 잠금·기관 간 격리", () => {
    it("클라이언트는 기관 문서를 직접 만들 수 없다 (submitOrgApplication 전용)", async () => {
        const { db } = clientFor(stranger);
        await expectDenied(addDoc(collection(db, "organizations"), { name: "가짜", status: "approved" }));
    });

    it("다른 기관 문서·하위 데이터는 읽기·쓰기 모두 차단된다", async () => {
        const { db } = clientFor(adminA);
        await expectDenied(getDoc(doc(db, "organizations/orgB")));
        await expectDenied(getDoc(doc(db, "organizations/orgB/employees/e1")));
        await expectDenied(getDoc(doc(db, "organizations/orgB/teams/t1/rosters/2026-11")));
        await expectDenied(setDoc(doc(db, "organizations/orgB/teams/t1/rosters/2026-11"), { employees: [] }));
        await expectDenied(getDocs(collection(db, "organizations/orgB/requests")));
    });

    it("자기 기관 데이터는 읽을 수 있다", async () => {
        const { db } = clientFor(adminB);
        await expectAllowed(getDoc(doc(db, "organizations/orgB")));
        await expectAllowed(getDoc(doc(db, "organizations/orgB/employees/e1")));
    });

    it("직원은 기관 정보를 수정할 수 없다", async () => {
        const { db } = clientFor(empA);
        await expectDenied(updateDoc(doc(db, "organizations/orgA"), { name: "변경" }));
    });

    it("관리자도 초대 코드는 6자리 대문자·숫자 형식으로만 바꿀 수 있다", async () => {
        const { db } = clientFor(adminA);
        await expectDenied(updateDoc(doc(db, "organizations/orgA"), { inviteCode: "abc" }));
        await expectAllowed(updateDoc(doc(db, "organizations/orgA"), { inviteCode: "QWE456" }));
    });
});

describe("organizations — 신청자 증빙서류 URL", () => {
    it("신청자는 자기 기관 폴더의 고유번호증 Storage URL만 저장할 수 있다", async () => {
        const { db } = clientFor(applicantP);
        await expectAllowed(updateDoc(doc(db, "organizations/orgP"), { uniqueNumberImageUrl: validImageUrl("orgP") }));
        await expectAllowed(updateDoc(doc(db, "organizations/orgP"), { uniqueNumberImageUrl: validImageUrl("orgP", "pdf") }));
    });

    it("다른 기관 경로·외부 URL·다른 파일명은 거부된다", async () => {
        const { db } = clientFor(applicantP);
        const ref = doc(db, "organizations/orgP");
        await expectDenied(updateDoc(ref, { uniqueNumberImageUrl: validImageUrl("orgA") }));
        await expectDenied(updateDoc(ref, { uniqueNumberImageUrl: "https://evil.example.com/x.jpg" }));
        await expectDenied(updateDoc(ref, { uniqueNumberImageUrl: "http://169.254.169.254/computeMetadata/v1/" }));
        await expectDenied(updateDoc(ref, {
            uniqueNumberImageUrl: "https://firebasestorage.googleapis.com/v0/b/x/o/organizations%2ForgP%2Fother.jpg?alt=media",
        }));
        await expectDenied(updateDoc(ref, { uniqueNumberImageUrl: 123 }));
    });

    it("신청자는 URL 외 필드(status 등)를 바꿀 수 없다", async () => {
        const { db } = clientFor(applicantP);
        await expectDenied(updateDoc(doc(db, "organizations/orgP"), { status: "approved" }));
        await expectDenied(updateDoc(doc(db, "organizations/orgP"), {
            uniqueNumberImageUrl: validImageUrl("orgP"), aiVerified: true,
        }));
    });

    it("pending이 아닌 신청이나 남의 신청은 수정할 수 없다", async () => {
        await expectDenied(updateDoc(doc(clientFor(applicantP).db, "organizations/orgR"), { uniqueNumberImageUrl: validImageUrl("orgR") }));
        await expectDenied(updateDoc(doc(clientFor(stranger).db, "organizations/orgP"), { uniqueNumberImageUrl: validImageUrl("orgP") }));
    });
});

describe("requests — 연장근로·근무변경 요청", () => {
    it("작성자 본인은 pending 요청만 삭제할 수 있다", async () => {
        const { db } = clientFor(empA);
        await expectAllowed(deleteDoc(doc(db, "organizations/orgA/requests/r1")));
        await expectDenied(deleteDoc(doc(db, "organizations/orgA/requests/r2")));
    });

    it("다른 직원의 pending 요청은 삭제할 수 없다", async () => {
        const { db } = clientFor(empA);
        await expectDenied(deleteDoc(doc(db, "organizations/orgA/requests/r3")));
    });

    it("작성자는 상태를 직접 바꿀 수 없다", async () => {
        const { db } = clientFor(empA);
        await expectDenied(updateDoc(doc(db, "organizations/orgA/requests/r1"), { status: "approved" }));
        await expectAllowed(updateDoc(doc(db, "organizations/orgA/requests/r1"), { reason: "사유 수정" }));
    });

    it("남의 명의나 승인 상태로 요청을 만들 수 없다", async () => {
        const { db } = clientFor(empA);
        const col = collection(db, "organizations/orgA/requests");
        await expectDenied(addDoc(col, { createdBy: "empA2", status: "pending" }));
        await expectDenied(addDoc(col, { createdBy: "empA", status: "approved" }));
        await expectAllowed(addDoc(col, { createdBy: "empA", status: "pending" }));
    });

    it("관리자는 승인된 요청도 삭제할 수 있고, 다른 기관 관리자는 못 한다", async () => {
        await expectDenied(deleteDoc(doc(clientFor(adminB).db, "organizations/orgA/requests/r2")));
        await expectAllowed(deleteDoc(doc(clientFor(adminA).db, "organizations/orgA/requests/r2")));
    });
});

describe("sharedLinks — 공유 근무표", () => {
    it("비로그인도 만료 전 링크는 단건 조회할 수 있다", async () => {
        const { db } = clientFor(null);
        await expectAllowed(getDoc(doc(db, "sharedLinks/valid")));
    });

    it("만료됐거나 만료일이 없는 구버전 링크는 조회할 수 없다", async () => {
        const { db } = clientFor(null);
        await expectDenied(getDoc(doc(db, "sharedLinks/expired")));
        await expectDenied(getDoc(doc(db, "sharedLinks/legacy")));
    });

    it("목록 조회(토큰 열거)는 관리자에게도 금지된다", async () => {
        await expectDenied(getDocs(collection(clientFor(adminA).db, "sharedLinks")));
        await expectDenied(getDocs(collection(clientFor(null).db, "sharedLinks")));
    });

    it("생성은 자기 기관 관리자만, 만료일은 90일 이내여야 한다", async () => {
        const { db } = clientFor(adminA);
        const base = { createdBy: "adminA", roster: [], teamName: "팀", year: 2026, month: 11 };
        const day = 86_400_000;
        await expectAllowed(setDoc(doc(db, "sharedLinks/ok"), {
            ...base, orgId: "orgA", expiresAt: Timestamp.fromMillis(Date.now() + 30 * day),
        }));
        await expectDenied(setDoc(doc(db, "sharedLinks/too-long"), {
            ...base, orgId: "orgA", expiresAt: Timestamp.fromMillis(Date.now() + 91 * day),
        }));
        await expectDenied(setDoc(doc(db, "sharedLinks/other-org"), {
            ...base, orgId: "orgB", expiresAt: Timestamp.fromMillis(Date.now() + 30 * day),
        }));
        await expectDenied(setDoc(doc(clientFor(empA).db, "sharedLinks/by-employee"), {
            ...base, createdBy: "empA", orgId: "orgA", expiresAt: Timestamp.fromMillis(Date.now() + 30 * day),
        }));
    });

    it("수정(만료 연장·orgId 변조)은 금지된다", async () => {
        const { db } = clientFor(adminA);
        await expectDenied(updateDoc(doc(db, "sharedLinks/valid"), { expiresAt: Timestamp.fromMillis(Date.now() + 10 ** 12) }));
    });
});

describe("notifications — 본인 알림만", () => {
    it("본인 알림은 읽을 수 있고 남의 알림은 읽을 수 없다", async () => {
        await expectAllowed(getDoc(doc(clientFor(empA).db, "notifications/n1")));
        await expectDenied(getDoc(doc(clientFor(empA2).db, "notifications/n1")));
    });
});

describe("feedbacks — 의견 작성자 uid·답변 필드", () => {
    const superAdmin: TestUser = { uid: "sa", email: "sa@example.com", role: "superAdmin" };

    it("본인 uid를 authorUid로 적은 의견, uid 없는 예전 형식 의견은 만들 수 있다", async () => {
        const db = clientFor(empA).db;
        await expectAllowed(addDoc(collection(db, "feedbacks"), { authorUid: "empA", message: "건의", status: "unread" }));
        await expectAllowed(addDoc(collection(db, "feedbacks"), { message: "예전 앱", status: "unread" }));
    });

    it("남의 uid를 authorUid로 적거나 답변 필드를 넣은 의견은 만들 수 없다", async () => {
        const db = clientFor(empA).db;
        await expectDenied(addDoc(collection(db, "feedbacks"), { authorUid: "empA2", message: "사칭", status: "unread" }));
        await expectDenied(addDoc(collection(db, "feedbacks"), { authorUid: "empA", message: "x", reply: "가짜 답변" }));
        await expectDenied(addDoc(collection(db, "feedbacks"), { message: "x", repliedBy: "sa" }));
    });

    it("처음부터 확인됨·답변 완료 상태로는 만들 수 없다", async () => {
        const db = clientFor(empA).db;
        await expectDenied(addDoc(collection(db, "feedbacks"), { authorUid: "empA", message: "x", status: "resolved" }));
        await expectDenied(addDoc(collection(db, "feedbacks"), { authorUid: "empA", message: "x", status: "read" }));
        await expectDenied(addDoc(collection(db, "feedbacks"), { authorUid: "empA", message: "x" }));
    });

    it("의견은 슈퍼관리자만 읽는다", async () => {
        await getAdminDb().doc("feedbacks/f1").set({ authorUid: "empA", message: "건의", status: "unread" });
        await expectDenied(getDoc(doc(clientFor(empA).db, "feedbacks/f1")));
        await expectAllowed(getDoc(doc(clientFor(superAdmin).db, "feedbacks/f1")));
    });
});
