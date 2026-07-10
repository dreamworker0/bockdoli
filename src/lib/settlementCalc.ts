/**
 * settlementCalc.ts
 * 복돌이 — 정산 계산 모듈 (연장근로, 가산수당)
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import type { ShiftType, OrgSettings, WeekSummary, PremiumPay, HourOverride } from '../types';
import {
    WEEKLY_STANDARD_HOURS,
    DAILY_STANDARD_HOURS,
    CODE_OFF,
    CODE_PAID_LEAVE,
    PAID_LEAVE_HOURS,
    WEEK_DAYS,
} from './constants';


// ═══════════════════════════════════════════
//  주차 분할
// ═══════════════════════════════════════════

/**
 * 요일 이름('일요일', '월' 등) → getDay() 인덱스 (0=일). 못 찾으면 -1
 * WEEK_DAYS는 단일 문자('일'~'토')이므로 첫 글자로 매칭합니다.
 */
export function weekdayIndexOf(name: string | undefined): number {
    if (!name) return -1;
    return WEEK_DAYS.indexOf(name.charAt(0) as typeof WEEK_DAYS[number]);
}

/**
 * 월을 주차로 분할 (기산점 기준, 매뉴얼 p.10)
 * @param year 연도
 * @param month 월 (1~12)
 * @param weekStart 주 기산점 ('일요일' | '월요일' | '1일')
 *   - 요일: 해당 요일마다 새 주 시작 (월 경계의 부분주 포함)
 *   - '1일': 1~7일, 8~14일, 15~21일, 22~28일, 29~말일 고정 분할
 * @returns WeekSummary[] (dates, startDay, endDay 포함, 시간은 0으로 초기화)
 */
export function splitIntoWeeks(
    year: number,
    month: number,
    weekStart: string = '일요일',
): WeekSummary[] {
    const daysInMonth = new Date(year, month, 0).getDate();
    const weeks: WeekSummary[] = [];

    const pushWeek = (dates: Date[]) => {
        if (dates.length === 0) return;
        weeks.push({
            weekIndex: weeks.length,
            startDay: dates[0].getDate(),
            endDay: dates[dates.length - 1].getDate(),
            dates,
            totalHours: 0,
            overtime: 0,
            nightHours: 0,
            workDays: 0,
        });
    };

    if (weekStart === '1일') {
        // 매월 1일 기산: 7일 고정 분할 (마지막 주는 29~말일)
        for (let day = 1; day <= daysInMonth; day += 7) {
            const dates: Date[] = [];
            for (let d = day; d <= Math.min(day + 6, daysInMonth); d++) {
                dates.push(new Date(year, month - 1, d));
            }
            pushWeek(dates);
        }
        return weeks;
    }

    const weekStartIdx = weekdayIndexOf(weekStart);
    const startDayOfWeek = weekStartIdx >= 0 ? weekStartIdx : 0;

    let currentWeekDates: Date[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month - 1, day);

        // 새 주 시작 체크 (기산점 요일이면 새 주)
        if (day > 1 && date.getDay() === startDayOfWeek && currentWeekDates.length > 0) {
            pushWeek(currentWeekDates);
            currentWeekDates = [];
        }
        currentWeekDates.push(date);
    }
    pushWeek(currentWeekDates);

    return weeks;
}

// ═══════════════════════════════════════════
//  코드 → 근로시간 변환 헬퍼
// ═══════════════════════════════════════════

/** 근무코드 → ShiftType 매핑 생성 */
export function buildShiftMap(shiftTypes: ShiftType[]): Record<string, ShiftType> {
    const map: Record<string, ShiftType> = {};
    for (const st of shiftTypes) {
        map[st.code] = st;
    }
    return map;
}

/** 셀 코드 → 해당 일의 근로시간/야간시간 조회 */
export function getCodeHours(
    code: string,
    shiftMap: Record<string, ShiftType>,
    settings: OrgSettings,
): { workHours: number; nightHours: number; isWorkDay: boolean } {
    if (!code || code === CODE_OFF) {
        return { workHours: 0, nightHours: 0, isWorkDay: false };
    }
    if (code === CODE_PAID_LEAVE) {
        const hours = settings.paidLeaveInclusion ? PAID_LEAVE_HOURS : 0;
        return { workHours: hours, nightHours: 0, isWorkDay: false };
    }
    const st = shiftMap[code];
    if (!st) {
        return { workHours: 0, nightHours: 0, isWorkDay: false };
    }
    return {
        workHours: st.actualWorkHours || 0,
        nightHours: st.nightHours || 0,
        isWorkDay: true,
    };
}

// ═══════════════════════════════════════════
//  월간 정산
// ═══════════════════════════════════════════

/**
 * 근무표의 HourOverride(actualWorkHours 필드) → 정산 입력용 override(workHours 필드) 변환
 * @returns 비어 있으면 undefined
 */
export function toSettlementOverrides(
    overrides?: Record<number, HourOverride>,
): Record<number, { workHours?: number; nightHours?: number }> | undefined {
    if (!overrides) return undefined;
    const map: Record<number, { workHours?: number; nightHours?: number }> = {};
    for (const [k, v] of Object.entries(overrides)) {
        map[Number(k)] = { workHours: v.actualWorkHours, nightHours: v.nightHours };
    }
    return Object.keys(map).length > 0 ? map : undefined;
}

export interface SettlementInput {
    /** 직원의 일별 근무코드 배열 (length = 해당 월 일수) */
    codes: string[];
    year: number;
    month: number;
    shiftTypes: ShiftType[];
    settings: OrgSettings;
    /** 공휴일 날짜 (해당 월, 1-based day 배열) */
    holidayDays: number[];
    /** 일별 시간 override: dayIdx → overrideValue */
    hourOverrides?: Record<number, { workHours?: number; nightHours?: number }>;
}

export interface SettlementResult {
    weeks: WeekSummary[];
    premiumPay: PremiumPay;
    totalWorkHours: number;
    totalNightHours: number;
    totalWorkDays: number;
}

/**
 * 1명 직원의 월간 정산 계산
 *
 * 연장근로 (매뉴얼 p.10):
 * - 일반: 주차별로 휴일근로를 제외하고 max(주40h 초과분, 일8h 초과분의 주간합)
 * - 유연: 휴일을 제외한 월간 근로시간 합계 − 월 법정근로시간
 *   (법정근로시간 = (40/7)×역일수, 설정에 따라 (40/7)×(역일수−휴일수))
 * 주휴일 요일의 휴일근로 처리는 상근직 전용 (매뉴얼 p.17).
 */
export function calculateMonthlySettlement(input: SettlementInput): SettlementResult {
    const { codes, year, month, shiftTypes, settings, holidayDays, hourOverrides } = input;
    const shiftMap = buildShiftMap(shiftTypes);
    const weeks = splitIntoWeeks(year, month, settings.weekStart);
    const holidaySet = new Set(holidayDays);
    // 주휴일(요일) 휴일근로 계산은 상근직 전용 — 교대직은 비번일이 주휴일이므로 요일 무관
    const weeklyHolidayIdx = settings.jobType === '상근직'
        ? weekdayIndexOf(settings.weeklyHoliday)
        : -1;

    let totalWorkHours = 0;
    let totalWorkHoursNonHoliday = 0;
    let totalNightHours = 0;
    let totalWorkDays = 0;
    let totalOvertime = 0;
    let totalHolidayUnder8 = 0;
    let totalHolidayOver8 = 0;

    // ── 주차별 계산 ──
    for (const week of weeks) {
        let weekHours = 0;              // 전체 근로시간 (휴일 포함, 표시·52h 점검용)
        let weekHoursNonHoliday = 0;    // 휴일 제외 근로시간 (연장 산정 베이스)
        let weekDailyExcess = 0;        // 휴일 제외, 일8h 초과분의 주간합
        let weekNight = 0;
        let weekWorkDays = 0;
        let holidayUnder8 = 0;
        let holidayOver8 = 0;

        for (const date of week.dates) {
            const dayIdx = date.getDate() - 1;
            const code = codes[dayIdx] || '';
            const dow = date.getDay();
            const isHoliday = holidaySet.has(date.getDate()) || dow === weeklyHolidayIdx;

            // override 확인
            let workHours: number;
            let nightHours: number;
            let isWorkDay: boolean;

            if (hourOverrides?.[dayIdx]) {
                workHours = hourOverrides[dayIdx].workHours ?? 0;
                nightHours = hourOverrides[dayIdx].nightHours ?? 0;
                isWorkDay = workHours > 0;
            } else {
                const h = getCodeHours(code, shiftMap, settings);
                workHours = h.workHours;
                nightHours = h.nightHours;
                isWorkDay = h.isWorkDay;
            }

            weekHours += workHours;
            weekNight += nightHours;
            if (isWorkDay) weekWorkDays++;

            if (isHoliday) {
                // 휴일 실근로만 휴일근로로 집계 (유급휴가 '휴' 등 비근로는 제외)
                if (isWorkDay) {
                    holidayUnder8 += Math.min(workHours, DAILY_STANDARD_HOURS);
                    holidayOver8 += Math.max(0, workHours - DAILY_STANDARD_HOURS);
                }
            } else {
                weekHoursNonHoliday += workHours;
                if (isWorkDay && workHours > DAILY_STANDARD_HOURS) {
                    weekDailyExcess += workHours - DAILY_STANDARD_HOURS;
                }
            }
        }

        // 연장근로 계산 (휴일근로 제외)
        let weekOvertime: number;
        if (settings.workHoursSystem === '유연') {
            // 유연근로: 주차별 연장 계산하지 않음 (월간 합산)
            weekOvertime = 0;
        } else {
            // 일반: max(주40h 초과분, 일8h 초과분의 주간합)
            const weeklyExcess = Math.max(0, weekHoursNonHoliday - WEEKLY_STANDARD_HOURS);
            weekOvertime = Math.max(weeklyExcess, weekDailyExcess);
        }

        week.totalHours = Math.round(weekHours * 100) / 100;
        week.overtime = Math.round(weekOvertime * 100) / 100;
        week.nightHours = Math.round(weekNight * 100) / 100;
        week.workDays = weekWorkDays;

        totalWorkHours += weekHours;
        totalWorkHoursNonHoliday += weekHoursNonHoliday;
        totalNightHours += weekNight;
        totalWorkDays += weekWorkDays;
        totalOvertime += weekOvertime;
        totalHolidayUnder8 += holidayUnder8;
        totalHolidayOver8 += holidayOver8;
    }

    // 유연근로: 휴일 제외 월간 합산 − 월 법정근로시간
    if (settings.workHoursSystem === '유연') {
        const daysInMonth = new Date(year, month, 0).getDate();
        const holidayCount = settings.legalHoursCalcMethod === '역일수-휴일수'
            ? [...holidaySet].filter(d => d >= 1 && d <= daysInMonth).length
            : 0;
        const monthlyStandard = (WEEKLY_STANDARD_HOURS / 7) * (daysInMonth - holidayCount);
        totalOvertime = Math.max(0, totalWorkHoursNonHoliday - monthlyStandard);
    }

    // 가산수당 계산
    const s1 = Math.round((totalOvertime + totalNightHours / 3) * 100) / 100;
    const s2 = Math.round((totalHolidayUnder8 + totalHolidayOver8 * 4 / 3) * 100) / 100;
    const s3 = Math.round((s1 + s2) * 100) / 100;

    const premiumPay: PremiumPay = {
        overtime: Math.round(totalOvertime * 100) / 100,
        nightWork: Math.round(totalNightHours * 100) / 100,
        s1,
        holidayUnder8: Math.round(totalHolidayUnder8 * 100) / 100,
        holidayOver8: Math.round(totalHolidayOver8 * 100) / 100,
        s2,
        s3,
    };

    return {
        weeks,
        premiumPay,
        totalWorkHours: Math.round(totalWorkHours * 100) / 100,
        totalNightHours: Math.round(totalNightHours * 100) / 100,
        totalWorkDays,
    };
}
