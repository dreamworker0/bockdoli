/**
 * purgeOrganizationData / permanentDeleteOrg — 기관 영구 삭제 범위·멱등성·슈퍼관리자 보호
 */
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { permanentDeleteOrg, purgeOrganizationData } from "../src/purgeOrganization";
import { SYSTEM_ADMIN_EMAIL, clearEmulators, expectHttpsError } from "./helpers";

const ORG = "orgA";
const OTHER = "orgB";

async function exists(path: string): Promise<boolean> {
    return (await getFirestore().doc(path).get()).exists;
}

async function authExists(uid: string): Promise<boolean> {
    try {
        await getAuth().getUser(uid);
        return true;
    } catch {
        return false;
    }
}

async function fileExists(path: string): Promise<boolean> {
    const [ok] = await getStorage().bucket().file(path).exists();
    return ok;
}

async function seed(): Promise<void> {
    const db = getFirestore();
    const auth = getAuth();
    const bucket = getStorage().bucket();

    await Promise.all([
        auth.createUser({ uid: "adminA", email: "admina@example.com" }),
        auth.createUser({ uid: "empA", email: "empa@example.com" }),
        auth.createUser({ uid: "superByRole", email: "super@example.com" }),
        auth.createUser({ uid: "sysAdmin", email: SYSTEM_ADMIN_EMAIL, emailVerified: true }),
        auth.createUser({ uid: "superByClaim", email: "claim@example.com" }),
        auth.createUser({ uid: "applicantAnon" }), // 제공자 없음 = 익명
        auth.createUser({ uid: "empB", email: "empb@example.com" }),
    ]);
    await auth.setCustomUserClaims("superByClaim", { role: "superAdmin" });

    await Promise.all([
        db.doc(`organizations/${ORG}`).set({ name: "A", status: "deleted", applicantUid: "applicantAnon" }),
        db.doc(`organizations/${ORG}/employees/e1`).set({ name: "직원" }),
        db.doc(`organizations/${ORG}/teams/t1`).set({ name: "팀" }),
        db.doc(`organizations/${ORG}/teams/t1/rosters/2026-11`).set({ employees: [] }),
        db.doc(`organizations/${ORG}/requests/r1`).set({ status: "pending" }),
        db.doc(`organizations/${OTHER}`).set({ name: "B", status: "approved" }),
        db.doc(`organizations/${OTHER}/employees/e1`).set({ name: "B직원" }),

        db.doc("users/adminA").set({ role: "admin", organizationId: ORG }),
        db.doc("users/empA").set({ role: "employee", organizationId: ORG }),
        db.doc("users/superByRole").set({ role: "superAdmin", organizationId: ORG }),
        db.doc("users/sysAdmin").set({ role: "admin", organizationId: ORG, email: SYSTEM_ADMIN_EMAIL }),
        db.doc("users/superByClaim").set({ role: "employee", organizationId: ORG }),
        db.doc("users/empB").set({ role: "employee", organizationId: OTHER }),

        db.doc("sharedLinks/sA").set({ orgId: ORG }),
        db.doc("sharedLinks/sB").set({ orgId: OTHER }),
        db.doc("rosterHistory/hA").set({ orgId: ORG }),
        db.doc("rosterHistory/hB").set({ orgId: OTHER }),
        db.doc("notifications/nOrg").set({ organizationId: ORG, targetUid: "x" }),
        db.doc("notifications/nUser").set({ organizationId: "", targetUid: "empA" }),
        db.doc("notifications/nB").set({ organizationId: OTHER, targetUid: "empB" }),

        bucket.file(`organizations/${ORG}/uniqueNumberImage.jpg`).save("a"),
        bucket.file(`organizations/${ORG}/docs/extra.pdf`).save("a"),
        bucket.file(`organizations/${OTHER}/uniqueNumberImage.jpg`).save("b"),
    ]);
}

beforeEach(async () => {
    await clearEmulators();
    await seed();
});

describe("purgeOrganizationData", () => {
    it("기관 문서·하위 컬렉션·구성원·전역 컬렉션·Storage를 모두 지운다", async () => {
        const result = await purgeOrganizationData(ORG);

        expect(await exists(`organizations/${ORG}`)).toBe(false);
        expect(await exists(`organizations/${ORG}/employees/e1`)).toBe(false);
        expect(await exists(`organizations/${ORG}/teams/t1/rosters/2026-11`)).toBe(false);
        expect(await exists(`organizations/${ORG}/requests/r1`)).toBe(false);

        expect(await exists("users/adminA")).toBe(false);
        expect(await exists("users/empA")).toBe(false);
        expect(await authExists("adminA")).toBe(false);
        expect(await authExists("empA")).toBe(false);
        expect(await authExists("applicantAnon")).toBe(false);

        expect(await exists("sharedLinks/sA")).toBe(false);
        expect(await exists("rosterHistory/hA")).toBe(false);
        expect(await exists("notifications/nOrg")).toBe(false);
        expect(await exists("notifications/nUser")).toBe(false);

        expect(await fileExists(`organizations/${ORG}/uniqueNumberImage.jpg`)).toBe(false);
        expect(await fileExists(`organizations/${ORG}/docs/extra.pdf`)).toBe(false);

        expect(result).toEqual({ usersDeleted: 2, authAccountsDeleted: 3, globalDocsDeleted: 4 });
    });

    it("다른 기관 데이터는 건드리지 않는다", async () => {
        await purgeOrganizationData(ORG);

        expect(await exists(`organizations/${OTHER}`)).toBe(true);
        expect(await exists(`organizations/${OTHER}/employees/e1`)).toBe(true);
        expect(await exists("users/empB")).toBe(true);
        expect(await authExists("empB")).toBe(true);
        expect(await exists("sharedLinks/sB")).toBe(true);
        expect(await exists("rosterHistory/hB")).toBe(true);
        expect(await exists("notifications/nB")).toBe(true);
        expect(await fileExists(`organizations/${OTHER}/uniqueNumberImage.jpg`)).toBe(true);
    });

    it("슈퍼관리자(role·custom claim·시스템 관리자 이메일)는 삭제하지 않고 기관 연결만 끊는다", async () => {
        await purgeOrganizationData(ORG);

        for (const uid of ["superByRole", "sysAdmin", "superByClaim"]) {
            expect(await authExists(uid)).toBe(true);
            const snap = await getFirestore().doc(`users/${uid}`).get();
            expect(snap.exists).toBe(true);
            expect(snap.data()?.organizationId).toBeNull();
        }
    });

    it("익명이 아닌 신청자 계정은 지우지 않는다", async () => {
        await getAuth().deleteUser("applicantAnon");
        await getAuth().createUser({ uid: "applicantAnon", email: "applicant@example.com", password: "test-password" });

        await purgeOrganizationData(ORG);

        expect(await authExists("applicantAnon")).toBe(true);
    });

    it("다시 실행해도 실패하지 않는다 (멱등)", async () => {
        await purgeOrganizationData(ORG);
        await expect(purgeOrganizationData(ORG)).resolves.toEqual({
            usersDeleted: 0, authAccountsDeleted: 0, globalDocsDeleted: 0,
        });
    });

    it("경로 조작이 가능한 orgId는 거부한다", async () => {
        await expect(purgeOrganizationData("orgA/teams")).rejects.toThrow();
        await expect(purgeOrganizationData("")).rejects.toThrow();
        expect(await exists(`organizations/${ORG}`)).toBe(true);
    });
});

describe("permanentDeleteOrg (Callable)", () => {
    const call = (data: unknown, auth?: { uid: string; token: Record<string, unknown> }) =>
        permanentDeleteOrg.run({ data, auth, rawRequest: {} } as never);

    it("비로그인은 거부된다", async () => {
        await expectHttpsError(call({ orgId: ORG }), "unauthenticated");
    });

    it("슈퍼관리자가 아니면 거부된다", async () => {
        await expectHttpsError(call({ orgId: ORG }, { uid: "adminA", token: {} }), "permission-denied");
    });

    it("삭제 처리되지 않은 기관은 영구 삭제할 수 없다", async () => {
        await expectHttpsError(
            call({ orgId: OTHER }, { uid: "superByRole", token: { role: "superAdmin" } }),
            "failed-precondition"
        );
        expect(await exists(`organizations/${OTHER}`)).toBe(true);
    });

    it("잘못된 orgId·없는 기관을 구분한다", async () => {
        const auth = { uid: "superByRole", token: { role: "superAdmin" } };
        await expectHttpsError(call({ orgId: "a/b" }, auth), "invalid-argument");
        await expectHttpsError(call({}, auth), "invalid-argument");
        await expectHttpsError(call({ orgId: "nope" }, auth), "not-found");
    });

    it("users 문서 role이 superAdmin이면 삭제된 기관을 영구 삭제한다", async () => {
        const result = await call({ orgId: ORG }, { uid: "superByRole", token: {} });
        expect(result).toMatchObject({ usersDeleted: 2 });
        expect(await exists(`organizations/${ORG}`)).toBe(false);
    });
});
