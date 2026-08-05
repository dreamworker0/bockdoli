/**
 * Firestore — 공휴일 (Holidays) 관리
 *
 * 전역 공휴일: holidays/{year}  (공공데이터포털 API 캐싱)
 * 기관 커스텀: organizations/{orgId}/customHolidays/{id}
 */
import {
    doc, getDoc, setDoc, deleteDoc,
    collection, query, getDocs, orderBy,
    serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebaseDb';
import { formatYearMonth } from '../dateUtils';

// ========================
// 공휴일 타입
// ========================

export interface Holiday {
    date: string;   // YYYY-MM-DD
    name: string;   // 공휴일명
    isCustom?: boolean;
}

export interface HolidayYear {
    year: number;
    holidays: Holiday[];
    fetchedAt?: unknown; // serverTimestamp
}

// ========================
// 전역 공휴일 (API 캐시)
// ========================

const holidayYearDoc = (year: number) => doc(db, 'holidays', String(year));

/** 연도별 공휴일 조회 (캐시) */
export const getHolidaysByYear = async (year: number): Promise<Holiday[]> => {
    const snap = await getDoc(holidayYearDoc(year));
    if (snap.exists()) {
        const data = snap.data() as HolidayYear;
        return data.holidays || [];
    }
    return [];
};

/** 연도별 공휴일 캐시 저장 */
export const saveHolidayCache = async (year: number, holidays: Holiday[]): Promise<void> => {
    await setDoc(holidayYearDoc(year), {
        year,
        holidays,
        fetchedAt: serverTimestamp(),
    });
};

/** 특정 월의 공휴일 날짜 목록 (1-based day) */
export const getHolidayDaysForMonth = async (year: number, month: number): Promise<number[]> => {
    const holidays = await getHolidaysByYear(year);
    const prefix = formatYearMonth(year, month);
    return holidays
        .filter(h => h.date.startsWith(prefix))
        .map(h => parseInt(h.date.split('-')[2], 10));
};

// ========================
// 기관 커스텀 공휴일
// ========================

const customHolidaysCol = (orgId: string) =>
    collection(db, 'organizations', orgId, 'customHolidays');

const customHolidayDoc = (orgId: string, holidayId: string) =>
    doc(db, 'organizations', orgId, 'customHolidays', holidayId);

/** 기관 커스텀 공휴일 목록 조회 */
export const getCustomHolidays = async (orgId: string): Promise<(Holiday & { id: string })[]> => {
    const q = query(customHolidaysCol(orgId), orderBy('date', 'asc'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }) as Holiday & { id: string });
};

/** 커스텀 공휴일 추가 */
export const addCustomHoliday = async (
    orgId: string,
    data: { date: string; name: string },
): Promise<string> => {
    const ref = doc(customHolidaysCol(orgId));
    await setDoc(ref, {
        ...data,
        isCustom: true,
        createdAt: serverTimestamp(),
    });
    return ref.id;
};

/** 커스텀 공휴일 삭제 */
export const removeCustomHoliday = async (orgId: string, holidayId: string): Promise<void> => {
    await deleteDoc(customHolidayDoc(orgId, holidayId));
};

// ========================
// 공휴일 로드 (Cloud Function이 캐싱 담당)
// ========================

/**
 * 연도별 공휴일 로드
 *
 * Cloud Function(syncHolidays)이 매일 06:00 KST에
 * 공공데이터포털 API를 호출하여 Firestore에 캐싱합니다.
 * 프론트에서는 Firestore만 읽습니다.
 *
 * @param year 연도
 */
export const fetchAndCacheHolidays = async (
    year: number,
     
    _serviceKey?: string,
): Promise<Holiday[]> => {
    return getHolidaysByYear(year);
};

