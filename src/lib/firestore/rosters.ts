/**
 * Firestore — 월간 근무표 (Rosters) CRUD
 * 경로: organizations/{orgId}/teams/{teamId}/rosters/{YYYY-MM}
 *
 * 문서 ID를 'YYYY-MM' (예: '2026-03') 형식으로 사용하여
 * 팀/년-월 단위로 유일하게 관리합니다.
 */
import {
    doc, getDoc, setDoc, updateDoc,
    collection, getDocs,
    serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { MonthlyRoster, RosterCell } from '../../types';

// ========================
// 헬퍼
// ========================
const rosterDocId = (year: number, month: number) =>
    `${year}-${String(month).padStart(2, '0')}`;

const rosterDoc = (orgId: string, teamId: string, year: number, month: number) =>
    doc(db, 'organizations', orgId, 'teams', teamId, 'rosters', rosterDocId(year, month));

// ========================
// CRUD
// ========================

/** 근무표 조회 */
export const getRoster = async (
    orgId: string,
    teamId: string,
    year: number,
    month: number,
): Promise<MonthlyRoster | null> => {
    const snap = await getDoc(rosterDoc(orgId, teamId, year, month));
    if (!snap.exists()) return null;
    return { ...snap.data(), year, month, teamId } as MonthlyRoster;
};

/** 근무표 저장 (생성 또는 덮어쓰기) */
export const saveRoster = async (
    orgId: string,
    teamId: string,
    roster: MonthlyRoster,
): Promise<void> => {
    const { year, month } = roster;
    await setDoc(rosterDoc(orgId, teamId, year, month), {
        ...roster,
        updatedAt: serverTimestamp(),
        version: (roster.version || 0) + 1,
    });
};

/** 근무표 셀 단위 업데이트 */
export const updateRosterCell = async (
    orgId: string,
    teamId: string,
    year: number,
    month: number,
    employeeIndex: number,
    dayIndex: number,
    newCell: RosterCell,
): Promise<void> => {
    const ref = rosterDoc(orgId, teamId, year, month);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('근무표가 존재하지 않습니다.');

    const data = snap.data() as MonthlyRoster;
    data.employees[employeeIndex].days[dayIndex] = newCell;

    await updateDoc(ref, {
        employees: data.employees,
        updatedAt: serverTimestamp(),
        version: (data.version || 0) + 1,
    });
};

/** 근무표 존재 여부 확인 */
export const rosterExists = async (
    orgId: string,
    teamId: string,
    year: number,
    month: number,
): Promise<boolean> => {
    const snap = await getDoc(rosterDoc(orgId, teamId, year, month));
    return snap.exists();
};

/** 가장 최근 근무표에서 실제 데이터가 있는 마지막 날짜의 다음날 반환 */
export const getLastRosterDate = async (
    orgId: string,
    teamId: string,
): Promise<string | null> => {
    const colRef = collection(db, 'organizations', orgId, 'teams', teamId, 'rosters');
    const snap = await getDocs(colRef);
    if (snap.empty) return null;
    // 가장 최근(미래) 문서 ID 찾기
    let latestId = '';
    let latestDoc: typeof snap.docs[0] | null = null;
    for (const d of snap.docs) {
        if (d.id > latestId) { latestId = d.id; latestDoc = d; }
    }
    if (!latestDoc) return null;
    const [y, m] = latestId.split('-').map(Number);
    if (!y || !m) return null;

    // roster 데이터에서 마지막으로 코드가 있는 dayIndex 찾기
    const data = latestDoc.data();
    const employees = data.employees as { days: { code: string }[] }[] | undefined;
    let lastDayIdx = -1;
    if (employees) {
        for (const emp of employees) {
            for (let i = emp.days.length - 1; i >= 0; i--) {
                if (emp.days[i]?.code) {
                    if (i > lastDayIdx) lastDayIdx = i;
                    break;
                }
            }
        }
    }

    if (lastDayIdx < 0) {
        // 데이터가 없으면 해당 월의 마지막 날 + 1
        const lastDay = new Date(y, m, 0).getDate();
        const next = new Date(y, m - 1, lastDay + 1);
        return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
    }

    // lastDayIdx는 0-based, 날짜는 (lastDayIdx + 1)일 → 다음날
    const nextDay = new Date(y, m - 1, lastDayIdx + 2);
    return `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`;
};
