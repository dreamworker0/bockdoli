/**
 * autoPurgeOrgs — 삭제 기관 30일 퍼지 + 방치된 신청서(서류 없는 pending) 24시간 정리
 */
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { purgeAbandonedApplications, purgeExpiredDeletedOrgs } from "../src/autoPurgeOrgs";
import { clearEmulators } from "./helpers";

const NOW = new Date("2026-12-01T00:00:00Z");
const hoursAgo = (h: number) => Timestamp.fromMillis(NOW.getTime() - h * 3_600_000);
const daysAgo = (d: number) => hoursAgo(d * 24);

async function exists(path: string): Promise<boolean> {
    return (await getFirestore().doc(path).get()).exists;
}

beforeEach(async () => {
    await clearEmulators();
});

describe("purgeAbandonedApplications", () => {
    beforeEach(async () => {
        const db = getFirestore();
        await getAuth().createUser({ uid: "anonOld" });
        await Promise.all([
            // 대상: 서류 없이 25시간 방치된 pending
            db.doc("organizations/abandoned").set({ status: "pending", uniqueNumberImageUrl: "", applicantUid: "anonOld", createdAt: hoursAgo(25) }),
            // 제외: 방금 만든 신청(서류 올리는 중일 수 있음)
            db.doc("organizations/fresh").set({ status: "pending", uniqueNumberImageUrl: "", createdAt: hoursAgo(1) }),
            // 제외: 서류가 연결된 신청
            db.doc("organizations/withDoc").set({ status: "pending", uniqueNumberImageUrl: "https://x", createdAt: hoursAgo(48) }),
            // 제외: 이미 처리된 신청
            db.doc("organizations/rejected").set({ status: "rejected", uniqueNumberImageUrl: "", createdAt: hoursAgo(48) }),
            // 제외: createdAt이 없는 문서(서버 생성 경로가 아님)
            db.doc("organizations/noCreatedAt").set({ status: "pending", uniqueNumberImageUrl: "" }),
            getStorage().bucket().file("organizations/abandoned/uniqueNumberImage.jpg").save("partial"),
        ]);
    });

    it("24시간 넘게 서류 없이 남은 pending 신청만 신청자 계정·파일과 함께 지운다", async () => {
        const result = await purgeAbandonedApplications(NOW);

        expect(result).toEqual({ purged: ["abandoned"], failed: [] });
        expect(await exists("organizations/abandoned")).toBe(false);
        await expect(getAuth().getUser("anonOld")).rejects.toMatchObject({ code: "auth/user-not-found" });
        const [fileLeft] = await getStorage().bucket().file("organizations/abandoned/uniqueNumberImage.jpg").exists();
        expect(fileLeft).toBe(false);

        for (const id of ["fresh", "withDoc", "rejected", "noCreatedAt"]) {
            expect(await exists(`organizations/${id}`)).toBe(true);
        }
    });
});

describe("purgeExpiredDeletedOrgs", () => {
    it("삭제 후 30일이 지난 기관만 영구 삭제한다", async () => {
        const db = getFirestore();
        await Promise.all([
            db.doc("organizations/old").set({ status: "deleted", deletedAt: daysAgo(31) }),
            db.doc("organizations/old/employees/e1").set({ name: "직원" }),
            db.doc("organizations/recent").set({ status: "deleted", deletedAt: daysAgo(29) }),
            db.doc("organizations/active").set({ status: "approved" }),
        ]);

        const result = await purgeExpiredDeletedOrgs(NOW);

        expect(result).toEqual({ purged: ["old"], failed: [] });
        expect(await exists("organizations/old")).toBe(false);
        expect(await exists("organizations/old/employees/e1")).toBe(false);
        expect(await exists("organizations/recent")).toBe(true);
        expect(await exists("organizations/active")).toBe(true);
    });
});
