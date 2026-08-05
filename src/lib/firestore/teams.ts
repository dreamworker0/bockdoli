/**
 * Firestore — 팀 (Teams) CRUD
 * 경로: organizations/{orgId}/teams/{teamId}
 */
import {
    doc, getDoc, setDoc, updateDoc, deleteDoc,
    collection, query, orderBy, getDocs,
    serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebaseDb';
import type { Team } from '../../types';

// ========================
// 컬렉션 참조 헬퍼
// ========================
const teamsCol = (orgId: string) => collection(db, 'organizations', orgId, 'teams');
const teamDoc = (orgId: string, teamId: string) => doc(db, 'organizations', orgId, 'teams', teamId);

// ========================
// CRUD
// ========================

/** 팀 생성 */
export const createTeam = async (orgId: string, data: Omit<Team, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
    const ref = doc(teamsCol(orgId));
    await setDoc(ref, {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return ref.id;
};

/** 팀 단건 조회 */
export const getTeam = async (orgId: string, teamId: string): Promise<Team | null> => {
    const snap = await getDoc(teamDoc(orgId, teamId));
    return snap.exists() ? { id: snap.id, ...snap.data() } as Team : null;
};

/** 팀 목록 조회 */
export const getTeams = async (orgId: string): Promise<Team[]> => {
    const q = query(teamsCol(orgId), orderBy('createdAt', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }) as Team);
};

/** 팀 수정 */
export const updateTeam = async (orgId: string, teamId: string, data: Partial<Team>): Promise<void> => {
    await updateDoc(teamDoc(orgId, teamId), {
        ...data,
        updatedAt: serverTimestamp(),
    });
};

/** 팀 삭제 */
export const deleteTeam = async (orgId: string, teamId: string): Promise<void> => {
    await deleteDoc(teamDoc(orgId, teamId));
};

// ========================
// 실시간 구독
// ========================

/** 팀 목록 실시간 구독 */
export const subscribeTeams = (orgId: string, callback: (teams: Team[]) => void) => {
    const q = query(teamsCol(orgId), orderBy('createdAt', 'asc'));
    return onSnapshot(q, (snap) => {
        const teams = snap.docs.map(d => ({ id: d.id, ...d.data() }) as Team);
        callback(teams);
    }, (error) => {
        console.error('[subscribeTeams]', error);
    });
};

