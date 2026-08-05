/**
 * Firestore — 근무패턴 (Patterns) CRUD
 * 경로: organizations/{orgId}/teams/{teamId}/patterns/{patternId}
 */
import {
    doc, getDoc, setDoc, updateDoc, deleteDoc,
    collection, query, where, orderBy, getDocs,
    serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebaseDb';
import type { Pattern } from '../../types';

// ========================
// 컬렉션 참조 헬퍼
// ========================
const patternsCol = (orgId: string, teamId: string) =>
    collection(db, 'organizations', orgId, 'teams', teamId, 'patterns');

const patternDoc = (orgId: string, teamId: string, patternId: string) =>
    doc(db, 'organizations', orgId, 'teams', teamId, 'patterns', patternId);

// ========================
// CRUD
// ========================

/** 패턴 생성 */
export const createPattern = async (
    orgId: string,
    teamId: string,
    data: Omit<Pattern, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<string> => {
    const ref = doc(patternsCol(orgId, teamId));
    await setDoc(ref, {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return ref.id;
};

/** 패턴 단건 조회 */
export const getPattern = async (
    orgId: string,
    teamId: string,
    patternId: string,
): Promise<Pattern | null> => {
    const snap = await getDoc(patternDoc(orgId, teamId, patternId));
    return snap.exists() ? { id: snap.id, ...snap.data() } as Pattern : null;
};

/** 팀별 패턴 목록 조회 */
export const getPatterns = async (orgId: string, teamId: string): Promise<Pattern[]> => {
    const q = query(patternsCol(orgId, teamId), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }) as Pattern);
};

/** 팀 활성 패턴 조회 (type 기준) */
export const getActivePattern = async (
    orgId: string,
    teamId: string,
    type: 'common' | 'individual' = 'common',
): Promise<Pattern | null> => {
    const q = query(
        patternsCol(orgId, teamId),
        where('type', '==', type),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    // 클라이언트 정렬 (updatedAt 내림차순 — 가장 최근 패턴 반환)
    const docs = snap.docs
        .map(d => ({ id: d.id, ...d.data() }) as Pattern)
        .sort((a, b) => {
            const ta = (a as any).updatedAt?.toMillis?.() ?? 0;
            const tb = (b as any).updatedAt?.toMillis?.() ?? 0;
            return tb - ta;
        });
    return docs[0];
};

/** 패턴 수정 */
export const updatePattern = async (
    orgId: string,
    teamId: string,
    patternId: string,
    data: Partial<Pattern>,
): Promise<void> => {
    await updateDoc(patternDoc(orgId, teamId, patternId), {
        ...data,
        updatedAt: serverTimestamp(),
    });
};

/** 패턴 삭제 */
export const deletePattern = async (
    orgId: string,
    teamId: string,
    patternId: string,
): Promise<void> => {
    await deleteDoc(patternDoc(orgId, teamId, patternId));
};

// ========================
// 실시간 구독
// ========================

/** 팀별 패턴 실시간 구독 */
export const subscribePatterns = (
    orgId: string,
    teamId: string,
    callback: (patterns: Pattern[]) => void,
) => {
    const q = query(patternsCol(orgId, teamId), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snap) => {
        const patterns = snap.docs.map(d => ({ id: d.id, ...d.data() }) as Pattern);
        callback(patterns);
    }, (error) => {
        console.error('[subscribePatterns]', error);
    });
};
