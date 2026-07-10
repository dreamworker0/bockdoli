/**
 * sharedLinks.ts
 * 공유 근무표 링크 CRUD — 토큰 기반 비로그인 열람
 */
import { db } from '../firebase';
import {
    collection,
    doc,
    setDoc,
    getDoc,
    deleteDoc,
    query,
    where,
    getDocs,
    serverTimestamp,
} from 'firebase/firestore';

export interface SharedLink {
    id: string;           // = token
    orgId: string;
    teamId: string;
    year: number;
    month: number;
    createdBy: string;    // uid
    createdAt?: unknown;
    expiresAt?: string;   // ISO date — optional
}

const COL = 'sharedLinks';

/** 공유 링크 생성 (토큰을 ID로 사용) */
export async function createSharedLink(
    orgId: string,
    teamId: string,
    year: number,
    month: number,
    createdBy: string,
): Promise<SharedLink> {
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const link: SharedLink = {
        id: token,
        orgId,
        teamId,
        year,
        month,
        createdBy,
    };
    await setDoc(doc(db, COL, token), {
        ...link,
        createdAt: serverTimestamp(),
    });
    return link;
}

/** 토큰으로 공유 링크 조회 */
export async function getSharedLink(token: string): Promise<SharedLink | null> {
    const snap = await getDoc(doc(db, COL, token));
    if (!snap.exists()) return null;
    return { ...snap.data(), id: snap.id } as SharedLink;
}

/** 팀+월 기준 공유 링크 목록 */
export async function getSharedLinksForRoster(
    orgId: string,
    teamId: string,
    year: number,
    month: number,
): Promise<SharedLink[]> {
    const q = query(
        collection(db, COL),
        where('orgId', '==', orgId),
        where('teamId', '==', teamId),
        where('year', '==', year),
        where('month', '==', month),
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ ...d.data(), id: d.id }) as SharedLink);
}

/** 공유 링크 삭제 */
export async function deleteSharedLink(token: string): Promise<void> {
    await deleteDoc(doc(db, COL, token));
}
