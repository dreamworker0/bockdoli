/**
 * Firestore — 팀별 근무종류 (ShiftTypes) CRUD
 * 경로: organizations/{orgId}/teams/{teamId}/shiftTypes/{typeId}
 */
import {
    doc, getDoc, setDoc, updateDoc, deleteDoc,
    collection, query, orderBy, getDocs,
    onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebaseDb';
import type { ShiftType } from '../../types';

// ========================
// 컬렉션 참조 헬퍼
// ========================
const shiftTypesCol = (orgId: string, teamId: string) =>
    collection(db, 'organizations', orgId, 'teams', teamId, 'shiftTypes');

const shiftTypeDoc = (orgId: string, teamId: string, typeId: string) =>
    doc(db, 'organizations', orgId, 'teams', teamId, 'shiftTypes', typeId);

// ========================
// CRUD
// ========================

/** 근무종류 생성 */
export const createShiftType = async (
    orgId: string,
    teamId: string,
    data: Omit<ShiftType, 'id'>,
): Promise<string> => {
    const ref = doc(shiftTypesCol(orgId, teamId));
    await setDoc(ref, data);
    return ref.id;
};

/** 근무종류 단건 조회 */
export const getShiftType = async (
    orgId: string,
    teamId: string,
    typeId: string,
): Promise<ShiftType | null> => {
    const snap = await getDoc(shiftTypeDoc(orgId, teamId, typeId));
    return snap.exists() ? { id: snap.id, ...snap.data() } as ShiftType : null;
};

/** 근무종류 목록 조회 */
export const getShiftTypes = async (orgId: string, teamId: string): Promise<ShiftType[]> => {
    const q = query(shiftTypesCol(orgId, teamId), orderBy('sortOrder', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }) as ShiftType);
};

/** 근무종류 수정 */
export const updateShiftType = async (
    orgId: string,
    teamId: string,
    typeId: string,
    data: Partial<ShiftType>,
): Promise<void> => {
    await updateDoc(shiftTypeDoc(orgId, teamId, typeId), data);
};

/** 근무종류 삭제 */
export const deleteShiftType = async (
    orgId: string,
    teamId: string,
    typeId: string,
): Promise<void> => {
    await deleteDoc(shiftTypeDoc(orgId, teamId, typeId));
};

// ========================
// 실시간 구독
// ========================

/** 근무종류 목록 실시간 구독 */
export const subscribeShiftTypes = (
    orgId: string,
    teamId: string,
    callback: (shiftTypes: ShiftType[]) => void,
) => {
    const q = query(shiftTypesCol(orgId, teamId), orderBy('sortOrder', 'asc'));
    return onSnapshot(q, (snap) => {
        const types = snap.docs.map(d => ({ id: d.id, ...d.data() }) as ShiftType);
        callback(types);
    }, (error) => {
        console.error('[subscribeShiftTypes]', error);
    });
};

// ========================
// 기본 근무종류 초기화
// ========================

/** 팀에 기본 근무종류(비, 휴) 생성 */
export const initDefaultShiftTypes = async (orgId: string, teamId: string): Promise<void> => {
    const defaults: Omit<ShiftType, 'id'>[] = [
        {
            code: '비',
            name: '비번',
            startTime: '00:00',
            endTime: '00:00',
            breakHours: 0,
            actualWorkHours: 0,
            nightHours: 0,
            group: '주간에만',
            sortOrder: 98,
        },
        {
            code: '휴',
            name: '유급휴가',
            startTime: '09:00',
            endTime: '18:00',
            breakHours: 1,
            actualWorkHours: 8,
            nightHours: 0,
            group: '주간에만',
            sortOrder: 99,
        },
    ];
    for (const st of defaults) {
        await createShiftType(orgId, teamId, st);
    }
};
