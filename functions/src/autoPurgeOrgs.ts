import { getFirestore } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { log } from "./helpers";
import { purgeOrganizationData } from "./purgeOrganization";

const FN = "autoPurgeOrgs";

/**
 * 매일 새벽 4시(KST) 삭제된 기관 자동 영구 삭제
 * soft delete 후 30일이 경과한 기관을 purgeOrganizationData로 완전 삭제한다
 * (하위 컬렉션·Auth 계정·Storage·전역 컬렉션 포함).
 *
 * 개별 기관 실패는 기록 후 다음 기관을 계속 처리하고, 하나라도 실패했으면 마지막에 예외를 던져
 * Cloud Scheduler 재시도와 오류 감지가 동작하게 한다. 퍼지는 멱등이라 재시도해도 안전하다.
 */
export const autoPurgeOrgs = onSchedule(
    {
        schedule: "0 4 * * *", // KST 04:00 (timeZone이 Asia/Seoul이므로 cron은 KST 기준)
        timeZone: "Asia/Seoul",
        retryCount: 1,
        timeoutSeconds: 540,
        memory: "512MiB",
    },
    async function () {
        const db = getFirestore();
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const deletedOrgsSnap = await db
            .collection("organizations")
            .where("status", "==", "deleted")
            .where("deletedAt", "<=", thirtyDaysAgo)
            .get();

        if (deletedOrgsSnap.empty) {
            log("INFO", FN, "영구 삭제 대상 기관 없음");
            return;
        }

        let purged = 0;
        const failed: string[] = [];

        for (const orgDoc of deletedOrgsSnap.docs) {
            try {
                await purgeOrganizationData(orgDoc.id);
                purged++;
            } catch (err) {
                failed.push(orgDoc.id);
                log("ERROR", FN, `기관 영구 삭제 실패: ${orgDoc.id}`, { error: (err as Error).message });
            }
        }

        log("INFO", FN, `자동 영구 삭제 완료: 성공 ${purged}건, 실패 ${failed.length}건`);

        if (failed.length > 0) {
            throw new Error(`자동 영구 삭제 실패 ${failed.length}건: ${failed.join(", ")}`);
        }
    }
);
