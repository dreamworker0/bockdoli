import { getFirestore } from "firebase-admin/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { log } from "./helpers";
import { purgeOrganizationData } from "./purgeOrganization";

const FN = "autoPurgeOrgs";

const DAY_MS = 24 * 60 * 60 * 1000;
/** soft delete 후 영구 삭제까지 유예 기간 */
export const DELETED_ORG_RETENTION_DAYS = 30;
/** 증빙서류 없이 방치된 신청서를 정리하기까지 유예 기간 (정상 신청은 몇 분 안에 서류까지 끝난다) */
export const ABANDONED_APPLICATION_HOURS = 24;

export interface PurgeSummary {
    purged: string[];
    failed: string[];
}

async function purgeEach(orgIds: string[], label: string): Promise<PurgeSummary> {
    const summary: PurgeSummary = { purged: [], failed: [] };
    for (const orgId of orgIds) {
        try {
            await purgeOrganizationData(orgId);
            summary.purged.push(orgId);
        } catch (err) {
            summary.failed.push(orgId);
            log("ERROR", FN, `${label} 영구 삭제 실패: ${orgId}`, { error: (err as Error).message });
        }
    }
    return summary;
}

/** soft delete(status=deleted) 후 30일이 지난 기관 */
export async function purgeExpiredDeletedOrgs(now = new Date()): Promise<PurgeSummary> {
    const cutoff = new Date(now.getTime() - DELETED_ORG_RETENTION_DAYS * DAY_MS);
    const snap = await getFirestore()
        .collection("organizations")
        .where("status", "==", "deleted")
        .where("deletedAt", "<=", cutoff)
        .get();
    return purgeEach(snap.docs.map((d) => d.id), "삭제 기관");
}

/**
 * 방치된 신청서 — submitOrgApplication으로 만들어졌지만 증빙서류가 끝내 연결되지 않은 pending 신청.
 * 서류 업로드 단계에서 실패하거나 창을 닫으면 남는다. 신청자 정보(이름·이메일·전화번호)가 담겨 있으므로
 * 24시간이 지나면 신청서·익명 신청자 계정·Storage 폴더를 함께 지운다.
 *
 * uniqueNumberImageUrl == "" 단일 필드 조건으로 조회한다(자동 색인). 상태·생성 시각은 메모리에서 거른다.
 */
export async function purgeAbandonedApplications(now = new Date()): Promise<PurgeSummary> {
    const cutoff = now.getTime() - ABANDONED_APPLICATION_HOURS * 60 * 60 * 1000;
    const snap = await getFirestore()
        .collection("organizations")
        .where("uniqueNumberImageUrl", "==", "")
        .get();
    const targets = snap.docs
        .filter((d) => {
            const data = d.data();
            const createdAt: Date | undefined = data.createdAt?.toDate?.();
            return data.status === "pending" && createdAt !== undefined && createdAt.getTime() <= cutoff;
        })
        .map((d) => d.id);
    return purgeEach(targets, "방치된 신청");
}

/**
 * 매일 새벽 4시(KST) 기관 데이터 자동 정리
 *  1. soft delete 후 30일이 지난 기관 영구 삭제
 *  2. 증빙서류 없이 24시간 넘게 방치된 신청서 삭제
 * 둘 다 purgeOrganizationData(하위 컬렉션·Auth 계정·Storage·전역 컬렉션 포함)를 쓴다.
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
        const deleted = await purgeExpiredDeletedOrgs();
        const abandoned = await purgeAbandonedApplications();

        log("INFO", FN, "자동 정리 완료", {
            deletedOrgs: deleted.purged.length,
            abandonedApplications: abandoned.purged.length,
            failed: deleted.failed.length + abandoned.failed.length,
        });

        const failed = [...deleted.failed, ...abandoned.failed];
        if (failed.length > 0) {
            throw new Error(`자동 정리 실패 ${failed.length}건: ${failed.join(", ")}`);
        }
    }
);
