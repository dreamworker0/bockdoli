/**
 * settlementCalc.ts
 * 복돌이 — 정산 계산 모듈 (연장근로, 가산수당)
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import type { ShiftType, TeamSettings, WeekSummary, PremiumPay } from '../types';
import {
    WEEKLY_STANDARD_HOURS,
    CODE_OFF,
    CODE_PAID_LEAVE,
    PAID_LEAVE_HOURS,
    WEEK_DAYS,
} from './constants';


// ═══════════════════════════════════════════
//  주차 분할
// ═══════════════════════════════════════════

/**
 * 월을 주차로 분할 (기산점 기준)
 * @param year 연도
 * @param month 월 (1~12)
 * @param weekStart 주 기산점 ('일요일'~'토요일')
 * @returns WeekSummary[] (dates, startDay, endDay 포함, 시간은 0으로 초기화)
 */
export function splitIntoWeeks(
    year: number,
    month: number,
    weekStart: string = '일요일',
): WeekSummary[] {
    const weekStartIdx = WEEK_DAYS.indexOf(weekStart as typeof WEEK_DAYS[number]);
    const startDayOfWeek = weekStartIdx >= 0 ? weekStartIdx : 0;
    const daysInMonth = new Date(year, month, 0).getDate();

    const weeks: WeekSummary[] = [];
    let currentWeekDates: Date[] = [];
    let weekIndex = 0;

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month - 1, day);
        const dow = date.getDay();

        // 새 주 시작 체크 (기산점 요일이면 새 주)
        if (day > 1 && dow === startDayOfWeek && currentWeekDates.length > 0) {
            weeks.push({
                weekIndex,
                startDay: currentWeekDates[0].getDate(),
                endDay: currentWeekDates[currentWeekDates.length - 1].getDate(),
                dates: currentWeekDates,
                totalHours: 0,
                overtime: 0,
                nightHours: 0,
                workDays: 0,
            });
            weekIndex++;
            currentWeekDates = [];
        }

        currentWeekDates.push(date);
    }

    // 마지막 주
    if (currentWeekDates.length > 0) {
        weeks.push({
            weekIndex,
            startDay: currentWeekDates[0].getDate(),
            endDay: currentWeekDates[currentWeekDates.length - 1].getDate(),
            dates: currentWeekDates,
            totalHours: 0,
            overtime: 0,
            nightHours: 0,
            workDays: 0,
        });
    }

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
    settings: TeamSettings,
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

export interface SettlementInput {
    /** 직원의 일별 근무코드 배열 (length = 해당 월 일수) */
    codes: string[];
    year: number;
    month: number;
    shiftTypes: ShiftType[];
    settings: TeamSettings;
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
 */
export function calculateMonthlySettlement(input: SettlementInput): SettlementResult {
    const { codes, year, month, shiftTypes, settings, holidayDays, hourOverrides } = input;
    const shiftMap = buildShiftMap(shiftTypes);
    const weeks = splitIntoWeeks(year, month, settings.weekStart);
    const holidaySet = new Set(holidayDays);
    const weeklyHolidayIdx = WEEK_DAYS.indexOf(settings.weeklyHoliday as typeof WEEK_DAYS[number]);

    let totalWorkHours = 0;
    let totalNightHours = 0;
    let totalWorkDays = 0;
    let totalOvertime = 0;
    let totalHolidayUnder8 = 0;
    let totalHolidayOver8 = 0;

    // ── 주차별 계산 ──
    for (const week of weeks) {
        let weekHours = 0;
        let weekNight = 0;
        let weekWorkDays = 0;
        let _weekHolidayWork = 0;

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

            if (isHoliday && isWorkDay) {
                // 휴일 근로
                if (workHours <= 8) {
                    _weekHolidayWork += workHours;
                } else {
                    _weekHolidayWork += workHours;
                }
            }

            weekHours += workHours;
            weekNight += nightHours;
            if (isWorkDay) weekWorkDays++;
        }

        // 연장근로 계산
        let weekOvertime: number;
        if (settings.workHoursSystem === '유연') {
            // 유연근로: 주차별 연장 계산하지 않음 (월간 합산)
            weekOvertime = 0;
        } else {
            // 일반: 주 40h 초과분
            weekOvertime = Math.max(0, weekHours - WEEKLY_STANDARD_HOURS);
        }

        // 주차별 휴일근로
        let holidayUnder8 = 0;
        let holidayOver8 = 0;
        // 주차별 휴일 근로 분리 (간략화: 주 전체)
        for (const date of week.dates) {
            const dayIdx = date.getDate() - 1;
            const code = codes[dayIdx] || '';
            const dow = date.getDay();
            const isHoliday = holidaySet.has(date.getDate()) || dow === weeklyHolidayIdx;

            if (isHoliday) {
                let wh: number;
                if (hourOverrides?.[dayIdx]) {
                    wh = hourOverrides[dayIdx].workHours ?? 0;
                } else {
                    wh = getCodeHours(code, shiftMap, settings).workHours;
                }
                if (wh > 0) {
                    holidayUnder8 += Math.min(wh, 8);
                    holidayOver8 += Math.max(0, wh - 8);
                }
            }
        }

        week.totalHours = Math.round(weekHours * 100) / 100;
        week.overtime = Math.round(weekOvertime * 100) / 100;
        week.nightHours = Math.round(weekNight * 100) / 100;
        week.workDays = weekWorkDays;

        totalWorkHours += weekHours;
        totalNightHours += weekNight;
        totalWorkDays += weekWorkDays;
        totalOvertime += weekOvertime;
        totalHolidayUnder8 += holidayUnder8;
        totalHolidayOver8 += holidayOver8;
    }

    // 유연근로: 월간 합산으로 연장근로 재계산
    if (settings.workHoursSystem === '유연') {
        const monthlyStandard = WEEKLY_STANDARD_HOURS * (weeks.length); // 간략: 주수 × 40
        totalOvertime = Math.max(0, totalWorkHours - monthlyStandard);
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
