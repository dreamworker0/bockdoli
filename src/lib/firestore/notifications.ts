/**
 * Firestore — 알림 (Notifications) 관련 함수
 */
import {
    doc, updateDoc,
    collection, query, where, getDocs, addDoc,
    orderBy, limit, serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebaseDb';
import { snapToDoc } from './helpers';
import type { Notification } from '../../types';

// 알림 생성
export const createNotification = async (data: Omit<Notification, 'id' | 'read' | 'createdAt'>) => {
    return await addDoc(collection(db, 'notifications'), {
        ...data,
        read: false,
        createdAt: serverTimestamp(),
    });
};

// 알림 목록 조회
export const getNotifications = async (uid: string, limitCount = 20): Promise<Notification[]> => {
    const q = query(
        collection(db, 'notifications'),
        where('targetUid', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => snapToDoc<Notification>(d));
};

// 알림 읽음 처리
export const markNotificationRead = async (notificationId: string): Promise<void> => {
    await updateDoc(doc(db, 'notifications', notificationId), {
        read: true,
    });
};

// 미읽은 알림 실시간 구독
export const subscribeNotifications = (uid: string, callback: (notifications: Notification[]) => void) => {
    const q = query(
        collection(db, 'notifications'),
        where('targetUid', '==', uid),
        where('read', '==', false),
        orderBy('createdAt', 'desc'),
        limit(10)
    );
    return onSnapshot(q, (snap) => {
        const notifications = snap.docs.map(d => snapToDoc<Notification>(d));
        callback(notifications);
    }, (error) => {
        console.error('[subscribeNotifications]', error);
    });
};
