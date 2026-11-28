/**
 * storage.rules — 기관 서류(고유번호증 사본) 격리·업로드 제한
 * 규칙이 firestore.get 으로 users 문서를 보므로 Firestore 시드도 함께 넣는다.
 */
import { getFirestore as getAdminDb } from "firebase-admin/firestore";
import { getStorage as getAdminStorage } from "firebase-admin/storage";
import { deleteObject, getBytes, ref, uploadBytes } from "firebase/storage";
import { cleanupClients, clearEmulators, clientFor, type TestUser, expectAllowed, expectDenied } from "./helpers";

const empA = { uid: "empA", email: "empa@example.com" };
const adminA = { uid: "adminA", email: "admina@example.com" };
const adminB = { uid: "adminB", email: "adminb@example.com" };
const applicant: TestUser = { uid: "applicantA", provider: "anonymous" };
const otherAnon: TestUser = { uid: "anon2", provider: "anonymous" };

const FILE_A = "organizations/orgA/uniqueNumberImage.jpg";
const FILE_B = "organizations/orgB/uniqueNumberImage.jpg";
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

async function seed(): Promise<void> {
    const db = getAdminDb();
    const bucket = getAdminStorage().bucket();
    await Promise.all([
        db.doc("users/empA").set({ role: "employee", organizationId: "orgA" }),
        db.doc("users/adminA").set({ role: "admin", organizationId: "orgA" }),
        db.doc("users/adminB").set({ role: "admin", organizationId: "orgB" }),
        bucket.file(FILE_A).save(Buffer.from(JPEG), {
            contentType: "image/jpeg",
            metadata: { metadata: { uploaderUid: "applicantA" } },
        }),
        bucket.file(FILE_B).save(Buffer.from(JPEG), {
            contentType: "image/jpeg",
            metadata: { metadata: { uploaderUid: "someoneElse" } },
        }),
    ]);
}

beforeEach(async () => {
    await clearEmulators();
    await seed();
});

afterEach(async () => {
    await cleanupClients();
});

describe("기관 서류 읽기", () => {
    it("소속 구성원은 자기 기관 파일을 읽을 수 있고 다른 기관 파일은 못 읽는다", async () => {
        const { storage } = clientFor(empA);
        await expectAllowed(getBytes(ref(storage, FILE_A)));
        await expectDenied(getBytes(ref(storage, FILE_B)));
    });

    it("업로더 본인(익명 신청자)은 자기 파일을 다시 읽을 수 있다", async () => {
        await expectAllowed(getBytes(ref(clientFor(applicant).storage, FILE_A)));
        await expectDenied(getBytes(ref(clientFor(otherAnon).storage, FILE_A)));
    });

    it("비로그인은 읽을 수 없다", async () => {
        await expectDenied(getBytes(ref(clientFor(null).storage, FILE_A)));
    });
});

describe("기관 서류 업로드", () => {
    const target = "organizations/orgNew/uniqueNumberImage.jpg";

    it("업로더 표시가 있는 5MB 미만 이미지·PDF만 올릴 수 있다", async () => {
        const { storage } = clientFor(otherAnon);
        await expectAllowed(uploadBytes(ref(storage, target), JPEG, {
            contentType: "image/jpeg", customMetadata: { uploaderUid: "anon2" },
        }));
        await expectAllowed(uploadBytes(ref(storage, "organizations/orgNew2/uniqueNumberImage.pdf"), JPEG, {
            contentType: "application/pdf", customMetadata: { uploaderUid: "anon2" },
        }));
    });

    it("업로더 표시가 없거나 남의 uid면 거부된다", async () => {
        const { storage } = clientFor(otherAnon);
        await expectDenied(uploadBytes(ref(storage, target), JPEG, { contentType: "image/jpeg" }));
        await expectDenied(uploadBytes(ref(storage, target), JPEG, {
            contentType: "image/jpeg", customMetadata: { uploaderUid: "applicantA" },
        }));
    });

    it("허용되지 않은 형식이나 5MB 이상 파일은 거부된다", async () => {
        const { storage } = clientFor(otherAnon);
        const meta = { customMetadata: { uploaderUid: "anon2" } };
        await expectDenied(uploadBytes(ref(storage, target), JPEG, { ...meta, contentType: "text/html" }));
        await expectDenied(uploadBytes(ref(storage, target), new Uint8Array(5 * 1024 * 1024), {
            ...meta, contentType: "image/jpeg",
        }));
    });

    it("비로그인은 업로드할 수 없다", async () => {
        await expectDenied(uploadBytes(ref(clientFor(null).storage, target), JPEG, {
            contentType: "image/jpeg", customMetadata: { uploaderUid: "" },
        }));
    });

    it("organizations/ 밖의 경로(백업 등)는 누구도 쓸 수 없다", async () => {
        await expectDenied(uploadBytes(ref(clientFor(adminA).storage, "backups/firestore/x"), JPEG, {
            contentType: "image/jpeg", customMetadata: { uploaderUid: "adminA" },
        }));
    });
});

describe("기관 서류 덮어쓰기·삭제", () => {
    it("업로더라도 구성원이 아니면 기존 파일을 덮어쓸 수 없다", async () => {
        await expectDenied(uploadBytes(ref(clientFor(applicant).storage, FILE_A), JPEG, {
            contentType: "image/jpeg", customMetadata: { uploaderUid: "applicantA" },
        }));
    });

    it("다른 사용자가 자기 uid를 달아도 남의 기관 서류를 덮어쓸 수 없다", async () => {
        await expectDenied(uploadBytes(ref(clientFor(otherAnon).storage, FILE_B), JPEG, {
            contentType: "image/jpeg", customMetadata: { uploaderUid: "anon2" },
        }));
    });

    it("다른 기관 관리자는 삭제할 수 없고 자기 기관 관리자는 삭제할 수 있다", async () => {
        await expectDenied(deleteObject(ref(clientFor(adminB).storage, FILE_A)));
        await expectAllowed(deleteObject(ref(clientFor(adminA).storage, FILE_A)));
    });
});

describe("피드백 첨부 이미지", () => {
    const own = "feedbacks/empA/1700000000000_0.jpg";

    it("본인 폴더에 이미지를 올리고 다시 읽을 수 있다 (getDownloadURL 경로)", async () => {
        const { storage } = clientFor(empA);
        await expectAllowed(uploadBytes(ref(storage, own), JPEG, { contentType: "image/jpeg" }));
        await expectAllowed(getBytes(ref(storage, own)));
    });

    it("남의 폴더·이미지 외 형식·5MB 이상·비로그인 업로드는 거부된다", async () => {
        const { storage } = clientFor(empA);
        await expectDenied(uploadBytes(ref(storage, "feedbacks/adminA/x.jpg"), JPEG, { contentType: "image/jpeg" }));
        await expectDenied(uploadBytes(ref(storage, "feedbacks/empA/x.html"), JPEG, { contentType: "text/html" }));
        await expectDenied(uploadBytes(ref(storage, "feedbacks/empA/big.jpg"), new Uint8Array(5 * 1024 * 1024), {
            contentType: "image/jpeg",
        }));
        await expectDenied(uploadBytes(ref(clientFor(null).storage, "feedbacks/empA/y.jpg"), JPEG, { contentType: "image/jpeg" }));
    });

    it("다른 사용자는 남의 피드백 이미지를 읽거나 덮어쓸 수 없다", async () => {
        await uploadBytes(ref(clientFor(empA).storage, own), JPEG, { contentType: "image/jpeg" });
        const other = clientFor(adminB).storage;
        await expectDenied(getBytes(ref(other, own)));
        await expectDenied(uploadBytes(ref(clientFor(empA).storage, own), JPEG, { contentType: "image/jpeg" }));
    });

    it("슈퍼관리자는 피드백 이미지를 읽을 수 있다", async () => {
        await uploadBytes(ref(clientFor(empA).storage, own), JPEG, { contentType: "image/jpeg" });
        await expectAllowed(getBytes(ref(clientFor({ uid: "sa", role: "superAdmin" }).storage, own)));
    });
});
