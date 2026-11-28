import { onSchedule } from "firebase-functions/v2/scheduler";
import { getStorage } from "firebase-admin/storage";
import { v1 } from "@google-cloud/firestore";
import { log } from "./helpers";

const FN = "backupFirestore";

/**
 * 매일 새벽 3시(KST) Firestore 자동 백업
 * Cloud Storage에 exportDocuments로 저장
 *
 * 실패 시 예외를 던져 Cloud Scheduler 재시도(retryCount)와 오류 감지가 동작하게 한다.
 * (예전에는 로그만 남기고 성공 처리돼 백업 실패를 알아챌 수 없었다)
 */
export const backupFirestore = onSchedule(
    {
        schedule: "0 3 * * *", // KST 03:00 (timeZone이 Asia/Seoul이므로 cron은 KST 기준)
        timeZone: "Asia/Seoul",
        retryCount: 1,
    },
    async function () {
        const projectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT;
        if (!projectId) {
            throw new Error("프로젝트 ID 환경변수(GCLOUD_PROJECT)가 없습니다.");
        }
        // 프로젝트 기본 버킷(bockdoli.firebasestorage.app) 아래 backups/ — storage.rules에 경로가 없어 클라이언트 접근 불가.
        // (예전 `${projectId}.appspot.com`은 이 프로젝트에 존재하지 않는 버킷이었다)
        const bucket = `gs://${getStorage().bucket().name}/backups/firestore`;

        const dateStr = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
        const outputUri = `${bucket}/${dateStr}`;

        try {
            const client = new v1.FirestoreAdminClient();
            const databaseName = client.databasePath(projectId, "(default)");

            const [operation] = await client.exportDocuments({
                name: databaseName,
                outputUriPrefix: outputUri,
                collectionIds: [], // 빈 배열 = 모든 컬렉션
            });

            log("INFO", FN, `Firestore 백업 시작: ${outputUri}`, { operation: operation.name });
        } catch (err) {
            log("ERROR", FN, "Firestore 백업 실패", { error: (err as Error).message, outputUri });
            throw err;
        }
    }
);
