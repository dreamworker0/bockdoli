import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { maskUid } from "./mask";

const db = getFirestore();

/**
 * 특정 사용자에게 FCM 푸시 알림 전송
 */
export async function sendPushToUser(
    uid: string,
    notification: { title: string; body: string },
    data: Record<string, string> = {}
): Promise<void> {
    try {
        const userDoc = await db.collection("users").doc(uid).get();
        if (!userDoc.exists) return;

        const { fcmToken } = userDoc.data() as { fcmToken?: string };
        if (!fcmToken) return;

        await getMessaging().send({
            token: fcmToken,
            notification,
            data: { ...data, click_action: "https://bockdoli.web.app" },
            android: {
                priority: "high",
                notification: {
                    channelId: "bockdoli_default",
                    priority: "high",
                    defaultSound: true,
                    defaultVibrateTimings: true,
                },
            },
            webpush: {
                headers: { Urgency: "high" },
                fcmOptions: { link: "https://bockdoli.web.app" },
                notification: {
                    requireInteraction: true,
                    vibrate: [200, 100, 200],
                },
            },
        });

        console.log(`Push sent to ${maskUid(uid)}: ${notification.title}`);
    } catch (err: unknown) {
        // 만료된 토큰이면 삭제
        if ((err as { code?: string }).code === "messaging/registration-token-not-registered") {
            await db.collection("users").doc(uid).update({ fcmToken: null });
            console.log(`Expired token removed for ${maskUid(uid)}`);
        } else {
            console.error(`Push failed for ${maskUid(uid)}:`, (err as Error).message);
        }
    }
}

/**
 * Firestore 앱 내 알림 생성
 */
export async function createInAppNotification(
    targetUid: string,
    type: string,
    title: string,
    message: string,
    organizationId: string | null
): Promise<void> {
    await db.collection("notifications").add({
        targetUid,
        type,
        title,
        message,
        organizationId: organizationId || "",
        read: false,
        createdAt: new Date(),
    });
}
