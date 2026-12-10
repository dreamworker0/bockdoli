/**
 * Firestore — 피드백 (Feedbacks) 관련 함수
 */
import {
    doc, updateDoc,
    collection, query, getDocs, addDoc,
    orderBy, limit, serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebaseDb';
import { snapToDoc } from './helpers';
import type { Feedback } from '../../types';

// 피드백 생성
export const createFeedback = async (data: Omit<Feedback, 'id' | 'status' | 'createdAt'>) => {
    return await addDoc(collection(db, 'feedbacks'), {
        ...data,
        status: 'unread',
        createdAt: serverTimestamp(),
    });
};

// 전체 피드백 목록 조회
export const getAllFeedbacks = async (limitCount = 100): Promise<Feedback[]> => {
    const q = query(
        collection(db, 'feedbacks'),
        orderBy('createdAt', 'desc'),
        limit(limitCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => snapToDoc<Feedback>(d));
};

// 피드백 상태 수정
export const updateFeedback = async (feedbackId: string, data: Partial<Feedback>): Promise<void> => {
    await updateDoc(doc(db, 'feedbacks', feedbackId), data);
};

// 피드백 실시간 구독 (사이드바 배지용)
export const subscribeFeedbacks = (callback: (feedbacks: Feedback[]) => void) => {
    const q = query(
        collection(db, 'feedbacks'),
        orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snap) => {
        const feedbacks = snap.docs.map(d => snapToDoc<Feedback>(d));
        callback(feedbacks);
    }, (error) => {
        console.error('[subscribeFeedbacks]', error);
    });
};

/** 운영자가 아직 확인하지 않은 의견 — 답변 완료(resolved)도 확인한 것으로 센다(사이드바 배지·필터) */
export const isUnreadFeedback = (fb: Pick<Feedback, 'status'>): boolean =>
    fb.status !== 'read' && fb.status !== 'resolved';
