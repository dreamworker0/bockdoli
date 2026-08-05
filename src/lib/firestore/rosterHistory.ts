/**
 * rosterHistory.ts
 * 근무표 수정 이력 — 셀 변경 기록 + 조회
 */
import { db } from '../firebaseDb';
import { formatYearMonth } from '../dateUtils';
import {
    doc, getDoc,
    collection,
    addDoc,
    query,
    where,
    orderBy,
    getDocs,
    serverTimestamp,
    limit,
    updateDoc,
    type Timestamp,
} from 'firebase/firestore';

export interface RosterHistoryEntry {
    id: string;
    orgId: string;
    teamId: string;
    year: number;
    month: number;
    employeeId: string;
    employeeName: string;
    dayIndex: number;        // 0-based
    previousCode: string;
    newCode: string;
    changedBy: string;       // uid
    changedByName?: string;
    reason?: string;         // 변경 사유
    entryType?: 'manual' | 'revert'; // 변경 유형
    createdAt?: Timestamp;
}

const COL = 'rosterHistory';

/** 변경 이력 추가 */
export async function addHistoryEntry(
    entry: Omit<RosterHistoryEntry, 'id' | 'createdAt'>,
): Promise<void> {
    await addDoc(collection(db, COL), {
        ...entry,
        createdAt: serverTimestamp(),
    });
}

/** 팀+월 기준 이력 조회 (최신순, 최대 200건) */
export async function getRosterHistory(
    orgId: string,
    teamId: string,
    year: number,
    month: number,
    maxEntries = 200,
): Promise<RosterHistoryEntry[]> {
    const q = query(
        collection(db, COL),
        where('orgId', '==', orgId),
        where('teamId', '==', teamId),
        where('year', '==', year),
        where('month', '==', month),
        orderBy('createdAt', 'desc'),
        limit(maxEntries),
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ ...d.data(), id: d.id }) as RosterHistoryEntry);
}

/** 이력 되돌리기: 근무표에서 해당 셀을 이전 코드로 복원 + 새 이력 생성 */
export async function revertHistoryEntry(
    orgId: string,
    entry: RosterHistoryEntry,
    currentUserUid: string,
    currentUserName: string,
): Promise<void> {
    // 1) 근무표 로드
    const rosterDocId = formatYearMonth(entry.year, entry.month);
    const rosterRef = doc(db, 'organizations', orgId, 'teams', entry.teamId, 'rosters', rosterDocId);
    const rosterSnap = await getDoc(rosterRef);
    if (!rosterSnap.exists()) throw new Error('근무표가 존재하지 않습니다.');

    const rosterData = rosterSnap.data();
    const employees = rosterData.employees as { employeeId: string; employeeName: string; days: { code: string; originalCode?: string; isManuallyChanged?: boolean }[] }[];
    const empIdx = employees.findIndex(e => e.employeeId === entry.employeeId);
    if (empIdx === -1) throw new Error('직원을 찾을 수 없습니다.');

    const currentCode = employees[empIdx].days[entry.dayIndex]?.code;
    employees[empIdx].days[entry.dayIndex] = {
        code: entry.previousCode,
        originalCode: employees[empIdx].days[entry.dayIndex]?.originalCode,
        isManuallyChanged: true,
    };

    // 2) 근무표 업데이트
    await updateDoc(rosterRef, {
        employees,
        updatedAt: serverTimestamp(),
        version: (rosterData.version || 0) + 1,
    });

    // 3) 되돌리기 이력 추가
    await addHistoryEntry({
        orgId,
        teamId: entry.teamId,
        year: entry.year,
        month: entry.month,
        employeeId: entry.employeeId,
        employeeName: entry.employeeName,
        dayIndex: entry.dayIndex,
        previousCode: currentCode || '',
        newCode: entry.previousCode,
        changedBy: currentUserUid,
        changedByName: currentUserName,
        reason: '되돌리기',
        entryType: 'revert',
    });
}
