import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";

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
            data: { ...data, click_action: "https://vehicle-drive-log.web.app" },
            android: {
                priority: "high",
                notification: {
                    channelId: "vehicle_drive_log_default",
                    priority: "high",
                    defaultSound: true,
                    defaultVibrateTimings: true,
                },
            },
            webpush: {
                headers: { Urgency: "high" },
                fcmOptions: { link: "https://vehicle-drive-log.web.app" },
                notification: {
                    requireInteraction: true,
                    vibrate: [200, 100, 200],
                },
            },
        });

        console.log(`Push sent to ${uid}: ${notification.title}`);
    } catch (err: any) {
        // 만료된 토큰이면 삭제
        if (err.code === "messaging/registration-token-not-registered") {
            await db.collection("users").doc(uid).update({ fcmToken: null });
            console.log(`Expired token removed for ${uid}`);
        } else {
            console.error(`Push failed for ${uid}:`, err.message);
        }
    }
}

/**
 * 기관의 모든 사용자에게 알림 전송
 */
export async function sendPushToOrg(
    orgId: string,
    notification: { title: string; body: string },
    excludeUid: string | null = null
): Promise<void> {
    const membersSnap = await db
        .collection("users")
        .where("organizationId", "==", orgId)
        .get();

    const promises: Promise<void>[] = [];
    membersSnap.forEach((doc) => {
        if (doc.id !== excludeUid) {
            promises.push(sendPushToUser(doc.id, notification));
        }
    });

    await Promise.allSettled(promises);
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

/**
 * 기관 전체 사용자에게 앱 내 알림 생성
 */
export async function createInAppNotificationForOrg(
    orgId: string,
    type: string,
    title: string,
    message: string,
    excludeUid: string | null = null
): Promise<void> {
    const membersSnap = await db
        .collection("users")
        .where("organizationId", "==", orgId)
        .get();

    const batch = db.batch();
    membersSnap.forEach((userDoc) => {
        if (userDoc.id !== excludeUid) {
            const ref = db.collection("notifications").doc();
            batch.set(ref, {
                targetUid: userDoc.id,
                type,
                title,
                message,
                organizationId: orgId,
                read: false,
                createdAt: new Date(),
            });
        }
    });

    await batch.commit();
}
