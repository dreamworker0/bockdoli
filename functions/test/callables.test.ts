/**
 * Callable 함수 — joinOrganization · submitOrgApplication · manualAnalyzeDocument(권한·입력 검증)
 * 그리고 증빙서류 URL 경로 검증(resolveDocumentPath)
 *
 * manualAnalyzeDocument 는 Gemini 호출 직전까지(권한·입력·전제조건)만 검증한다.
 */
import { getFirestore } from "firebase-admin/firestore";
import { joinOrganization } from "../src/joinOrganization";
import { submitOrgApplication } from "../src/submitOrgApplication";
import { manualAnalyzeDocument, resolveDocumentPath } from "../src/analyzeOrgDocument";
import { clearEmulators, expectHttpsError } from "./helpers";

interface CallAuth {
    uid: string;
    token: Record<string, unknown>;
}

// onCall 의 run 은 CallableRequest 를 받는다 — 테스트에 필요한 필드만 채운다
function callable(fn: { run: (req: never) => unknown }) {
    return (data: unknown, auth?: CallAuth) => Promise.resolve(fn.run({ data, auth, rawRequest: {} } as never));
}

const google = (uid: string, email: string, name = ""): CallAuth => ({
    uid,
    token: { email, name, firebase: { sign_in_provider: "google.com" } },
});

beforeEach(async () => {
    await clearEmulators();
});

describe("joinOrganization", () => {
    const join = callable(joinOrganization);

    beforeEach(async () => {
        await getFirestore().doc("organizations/orgA").set({
            name: "A", status: "approved", inviteCode: "ABC234", applicantEmail: "boss@example.com",
        });
        await getFirestore().doc("organizations/orgPending").set({ name: "P", status: "pending", inviteCode: "PEN234" });
    });

    it("비로그인·익명 로그인은 거부된다", async () => {
        await expectHttpsError(join({ inviteCode: "ABC234" }), "unauthenticated");
        await expectHttpsError(join({ inviteCode: "ABC234" }, {
            uid: "anon", token: { firebase: { sign_in_provider: "anonymous" } },
        }), "permission-denied");
    });

    it("형식이 틀린 코드·없는 코드·승인 전 기관 코드는 거부된다", async () => {
        const user = google("u1", "u1@example.com");
        await expectHttpsError(join({ inviteCode: "abc234" }, user), "invalid-argument");
        await expectHttpsError(join({ inviteCode: "ABC23" }, user), "invalid-argument");
        await expectHttpsError(join({}, user), "invalid-argument");
        await expectHttpsError(join({ inviteCode: "ZZZ999" }, user), "not-found");
        await expectHttpsError(join({ inviteCode: "PEN234" }, user), "not-found");
    });

    it("관리자가 없으면 첫 가입자가 admin, 이후는 employee가 된다", async () => {
        await expect(join({ inviteCode: "ABC234" }, google("u1", "u1@example.com", "첫째"))).resolves
            .toEqual({ role: "admin", organizationId: "orgA" });
        await expect(join({ inviteCode: "ABC234" }, google("u2", "u2@example.com"))).resolves
            .toEqual({ role: "employee", organizationId: "orgA" });

        const u1 = (await getFirestore().doc("users/u1").get()).data()!;
        expect(u1).toMatchObject({ role: "admin", organizationId: "orgA", email: "u1@example.com", name: "첫째" });
    });

    it("신청자 이메일로 가입하면 관리자가 이미 있어도 admin이 된다", async () => {
        await join({ inviteCode: "ABC234" }, google("u1", "u1@example.com"));
        await expect(join({ inviteCode: "ABC234" }, google("boss", "boss@example.com"))).resolves
            .toMatchObject({ role: "admin" });
    });

    it("이미 기관에 소속된 계정은 다시 가입할 수 없다", async () => {
        await join({ inviteCode: "ABC234" }, google("u1", "u1@example.com"));
        await expectHttpsError(join({ inviteCode: "ABC234" }, google("u1", "u1@example.com")), "already-exists");
    });
});

describe("submitOrgApplication", () => {
    const submit = callable(submitOrgApplication);
    const valid = { orgName: " 행복복지관 ", applicantName: "홍길동", applicantEmail: "hong@example.com", applicantPhone: "010-1234-5678" };

    it("비로그인은 거부된다", async () => {
        await expectHttpsError(submit(valid), "unauthenticated");
    });

    it("필수값 누락·이메일 형식 오류·길이 초과는 거부된다", async () => {
        const auth = { uid: "anon1", token: {} };
        await expectHttpsError(submit({ ...valid, orgName: "  " }, auth), "invalid-argument");
        await expectHttpsError(submit({ ...valid, applicantEmail: "not-an-email" }, auth), "invalid-argument");
        await expectHttpsError(submit({ ...valid, orgName: "가".repeat(101) }, auth), "invalid-argument");
        await expectHttpsError(submit(null, auth), "invalid-argument");
    });

    it("서버가 신뢰 필드를 정하고 클라이언트가 보낸 status 등은 무시한다", async () => {
        const result = await submit({ ...valid, status: "approved", aiVerified: true, applicantUid: "victim" }, {
            uid: "anon1", token: {},
        }) as { orgId: string };

        const org = (await getFirestore().doc(`organizations/${result.orgId}`).get()).data()!;
        expect(org).toMatchObject({
            name: "행복복지관",
            applicantUid: "anon1",
            status: "pending",
            aiVerified: false,
            uniqueNumberImageUrl: "",
        });
    });

    it("휴대폰 번호는 필수이고 유선 번호는 거부된다 (승인 결과를 알림톡으로 보냄)", async () => {
        const auth = { uid: "anon1", token: {} };
        await expectHttpsError(submit({ ...valid, applicantPhone: "" }, auth), "invalid-argument");
        const noPhone: Partial<typeof valid> = { ...valid };
        delete noPhone.applicantPhone;
        await expectHttpsError(submit(noPhone, auth), "invalid-argument");
        await expectHttpsError(submit({ ...valid, applicantPhone: "02-123-4567" }, auth), "invalid-argument");
        await expectHttpsError(submit({ ...valid, applicantPhone: "031-1234-5678" }, auth), "invalid-argument");
        await expectHttpsError(submit({ ...valid, applicantPhone: "010-1234" }, auth), "invalid-argument");
        await expectHttpsError(submit({ ...valid, applicantPhone: "010-123-4567" }, auth), "invalid-argument");
        await expect(submit({ ...valid, applicantPhone: "01012345678" }, auth)).resolves.toHaveProperty("orgId");
        await expect(submit({ ...valid, applicantPhone: "011-123-4567" }, auth)).resolves.toHaveProperty("orgId");
    });
});

describe("manualAnalyzeDocument (권한·입력 검증)", () => {
    const analyze = callable(manualAnalyzeDocument);
    const superAdmin = { uid: "sa", token: { role: "superAdmin" } };

    it("비로그인·일반 사용자는 거부된다", async () => {
        await expectHttpsError(analyze({ orgId: "orgA" }), "unauthenticated");
        await expectHttpsError(analyze({ orgId: "orgA" }, { uid: "u1", token: {} }), "permission-denied");
    });

    it("users 문서 role이 superAdmin이면 claim이 없어도 통과한다", async () => {
        await getFirestore().doc("users/sa2").set({ role: "superAdmin" });
        await expectHttpsError(analyze({ orgId: "nope" }, { uid: "sa2", token: {} }), "not-found");
    });

    it("orgId 누락·없는 기관·증빙서류 없음을 구분한다", async () => {
        await getFirestore().doc("organizations/noImage").set({ name: "X", uniqueNumberImageUrl: "" });
        await expectHttpsError(analyze({}, superAdmin), "invalid-argument");
        await expectHttpsError(analyze({ orgId: "nope" }, superAdmin), "not-found");
        await expectHttpsError(analyze({ orgId: "noImage" }, superAdmin), "failed-precondition");
    });
});

describe("resolveDocumentPath — 증빙서류 URL → Storage 경로", () => {
    const bucket = "bockdoli.firebasestorage.app";
    const url = (path: string, host = "firebasestorage.googleapis.com", b = bucket) =>
        `https://${host}/v0/b/${b}/o/${encodeURIComponent(path)}?alt=media&token=t`;

    it("이 기관의 고유번호증(jpg·pdf)만 경로로 돌려준다", () => {
        expect(resolveDocumentPath(url("organizations/orgA/uniqueNumberImage.jpg"), "orgA", bucket))
            .toBe("organizations/orgA/uniqueNumberImage.jpg");
        expect(resolveDocumentPath(url("organizations/orgA/uniqueNumberImage.pdf"), "orgA", bucket))
            .toBe("organizations/orgA/uniqueNumberImage.pdf");
    });

    it.each([
        ["다른 기관", url("organizations/orgB/uniqueNumberImage.jpg")],
        ["다른 파일명", url("organizations/orgA/other.jpg")],
        ["상위 경로 이동", url("organizations/orgA/../orgB/uniqueNumberImage.jpg")],
        ["하위 폴더", url("organizations/orgA/x/uniqueNumberImage.jpg")],
        ["다른 버킷", url("organizations/orgA/uniqueNumberImage.jpg", undefined, "evil.appspot.com")],
        ["다른 호스트", url("organizations/orgA/uniqueNumberImage.jpg", "evil.example.com")],
        ["http", url("organizations/orgA/uniqueNumberImage.jpg").replace("https:", "http:")],
        ["포트 지정", url("organizations/orgA/uniqueNumberImage.jpg", "firebasestorage.googleapis.com:8443")],
        ["메타데이터 서버", "http://169.254.169.254/computeMetadata/v1/"],
        ["URL 아님", "not a url"],
        ["문자열 아님", 42],
        ["너무 긴 URL", `${url("organizations/orgA/uniqueNumberImage.jpg")}${"a".repeat(2100)}`],
    ])("%s → 거부", (_label, input) => {
        expect(resolveDocumentPath(input, "orgA", bucket)).toBeNull();
    });
});
