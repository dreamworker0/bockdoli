/**
 * onRequestNotify — 요청 생성/승인/반려 시 알림 전송
 *
 * 1. onCreate: 새 요청 → 기관 관리자에게 알림
 * 2. onUpdate: status 변경 → 신청자에게 알림
 */
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { getFirestore } from "firebase-admin/firestore";
import { sendPushToUser, createInAppNotification } from "./sendNotification";
import { log } from "./helpers";
import { maskUid } from "./mask";

const FN = "onRequestNotify";
const db = getFirestore();

/**
 * 요청 생성 시 — 기관 관리자에게 알림
 */
export const onRequestCreated = onDocumentCreated(
    {
        document: "organizations/{orgId}/requests/{requestId}",
        region: "asia-northeast3",
    },
    async (event) => {
        const data = event.data?.data();
        if (!data) return;

        const { orgId } = event.params;
        const { type, createdBy } = data;
        const typeName = type === "overtime" ? "연장근로" : "근무변경";

        // 신청자 이름 조회
        let applicantName = "직원";
        try {
            const userDoc = await db.collection("users").doc(createdBy).get();
            if (userDoc.exists) {
                const userData = userDoc.data()!;
                applicantName = userData.name || userData.email || "직원";
            }
        } catch (err: unknown) {
            log("WARNING", FN, `신청자 정보 조회 실패: ${maskUid(createdBy)}`, { error: (err as Error).message });
        }

        // 기관 관리자 목록 조회
        const adminsSnap = await db
            .collection("users")
            .where("organizationId", "==", orgId)
            .where("role", "==", "admin")
            .get();

        const title = `📋 ${typeName} 요청`;
        const message = `${applicantName}님이 ${typeName} 요청을 제출했습니다.`;

        const promises: Promise<void>[] = [];
        adminsSnap.forEach((adminDoc) => {
            // 신청자 본인이 관리자인 경우 제외
            if (adminDoc.id === createdBy) return;

            promises.push(
                createInAppNotification(adminDoc.id, "request_new", title, message, orgId)
            );
            promises.push(
                sendPushToUser(adminDoc.id, { title, body: message })
            );
        });

        await Promise.allSettled(promises);
        log("INFO", FN, `요청 생성 알림 전송: ${adminsSnap.size}명`, { orgId, type });
    }
);

/**
 * 요청 상태 변경 시 — 신청자에게 알림
 */
export const onRequestReviewed = onDocumentUpdated(
    {
        document: "organizations/{orgId}/requests/{requestId}",
        region: "asia-northeast3",
    },
    async (event) => {
        const before = event.data!.before.data();
        const after = event.data!.after.data();
        const { orgId } = event.params;

        // pending → approved/rejected 인 경우에만
        if (before.status !== "pending") return;
        if (after.status !== "approved" && after.status !== "rejected") return;

        const { type, createdBy, reviewReason } = after;
        const isApproved = after.status === "approved";
        const typeName = type === "overtime" ? "연장근로" : "근무변경";
        const statusText = isApproved ? "승인" : "반려";
        const icon = isApproved ? "✅" : "❌";

        const title = `${icon} ${typeName} ${statusText}`;
        let message = `${typeName} 요청이 ${statusText}되었습니다.`;
        if (reviewReason) {
            message += `\n사유: ${reviewReason}`;
        }

        const notifType = isApproved ? "approval" : "rejection";

        try {
            await Promise.all([
                createInAppNotification(createdBy, notifType, title, message, orgId),
                sendPushToUser(createdBy, { title, body: message }),
            ]);
            log("INFO", FN, `요청 ${statusText} 알림 전송: ${maskUid(createdBy)}`, { orgId, type, status: after.status });
        } catch (err: unknown) {
            log("ERROR", FN, `알림 전송 실패: ${maskUid(createdBy)}`, { error: (err as Error).message });
        }
    }
);
