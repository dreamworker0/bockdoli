/**
 * overtimeOptimizer.ts
 * 연장근로 최적화 추천 엔진
 *
 * 목표 S1 달성을 위해 주 52h 한도 내에서 최적 연장근로를 추천
 * 순수 함수 — Firebase 의존 없음
 */
import type { ShiftType, OrgSettings, MonthlyRoster, WeekSummary } from '../types';
import {
    calculateMonthlySettlement,
    splitIntoWeeks,
    buildShiftMap,
    getCodeHours,
    weekdayIndexOf,
    toSettlementOverrides,
    type SettlementResult,
} from './settlementCalc';
import {
    WEEKLY_MAX_HOURS,
    DAILY_MAX_HOURS,
} from './constants';

// ========================
// 타입
// ========================

export type Strategy = 'balanced' | 'focused';

export interface EmployeeAnalysis {
    employeeId: string;
    employeeName: string;
    settlement: SettlementResult;
    currentS1: number;
    gap: number;           // 목표 - 현재 (양수면 부족)
}

export interface OvertimeSlot {
    dayIdx: number;        // 0-based
    date: string;          // YYYY-MM-DD
    maxAddable: number;    // 이 날에 추가 가능한 최대 시간
    weekIdx: number;
    nightContrib: number;  // 22시 이후 걸리면 야간/3 기여
}

export interface OvertimeRecommendation {
    employeeId: string;
    employeeName: string;
    currentS1: number;
    targetS1: number;
    slots: { dayIdx: number; date: string; hours: number }[];
    expectedS1: number;
    achievable: boolean;
}

export interface TeamAnalysisResult {
    employees: EmployeeAnalysis[];
    recommendations: OvertimeRecommendation[];
    targetS1: number;
    strategy: Strategy;
}

// ========================
// 팀 분석
// ========================

export function analyzeTeam(
    roster: MonthlyRoster,
    shiftTypes: ShiftType[],
    settings: OrgSettings,
    holidayDays: number[],
): EmployeeAnalysis[] {
    return roster.employees.map(emp => {
        const codes = emp.days.map(d => d.code || '');
        const settlement = calculateMonthlySettlement({
            codes,
            year: roster.year,
            month: roster.month,
            shiftTypes,
            settings,
            holidayDays,
            hourOverrides: toSettlementOverrides(roster.hourOverrides?.[emp.employeeId]),
        });
        return {
            employeeId: emp.employeeId,
            employeeName: emp.employeeName,
            settlement,
            currentS1: settlement.premiumPay.s1,
            gap: 0, // 목표 설정 후 계산
        };
    });
}

// ========================
// 추천 생성
// ========================

export function generateRecommendations(
    roster: MonthlyRoster,
    shiftTypes: ShiftType[],
    settings: OrgSettings,
    holidayDays: number[],
    targetS1: number,
    strategy: Strategy = 'balanced',
): TeamAnalysisResult {
    const analyses = analyzeTeam(roster, shiftTypes, settings, holidayDays);
    const shiftMap = buildShiftMap(shiftTypes);

    // 목표 대비 gap 계산
    for (const a of analyses) {
        a.gap = Math.max(0, targetS1 - a.currentS1);
    }

    const recommendations: OvertimeRecommendation[] = [];

    for (const emp of analyses) {
        if (emp.gap <= 0) {
            recommendations.push({
                employeeId: emp.employeeId,
                employeeName: emp.employeeName,
                currentS1: emp.currentS1,
                targetS1,
                slots: [],
                expectedS1: emp.currentS1,
                achievable: true,
            });
            continue;
        }

        // 직원의 일별 코드
        const empData = roster.employees.find(e => e.employeeId === emp.employeeId);
        if (!empData) continue;

        const codes = empData.days.map(d => d.code || '');
        const empOverrides = roster.hourOverrides?.[emp.employeeId];
        const weeks = splitIntoWeeks(roster.year, roster.month, settings.weekStart);
        const holidaySet = new Set(holidayDays);
        const weeklyHolidayIdx = settings.jobType === '상근직'
            ? weekdayIndexOf(settings.weeklyHoliday)
            : -1;

        /** 일별 현재 근로/야간시간 (시간 가감 override 반영) */
        const getDayInfo = (dayIdx: number) => {
            const ov = empOverrides?.[dayIdx];
            if (ov) {
                const wh = ov.actualWorkHours ?? 0;
                return { workHours: wh, nightHours: ov.nightHours ?? 0, isWorkDay: wh > 0 };
            }
            return getCodeHours(codes[dayIdx], shiftMap, settings);
        };

        // 주별 현재 근로시간 계산
        const weeklyHours: number[] = weeks.map(w => {
            let h = 0;
            for (const date of w.dates) {
                h += getDayInfo(date.getDate() - 1).workHours;
            }
            return h;
        });

        // 각 날의 추가 가능 시간 계산
        const availableSlots: OvertimeSlot[] = [];
        for (let wi = 0; wi < weeks.length; wi++) {
            const weekRemaining = Math.max(0, WEEKLY_MAX_HOURS - weeklyHours[wi]);
            if (weekRemaining <= 0) continue;

            const weekUsed = 0;
            for (const date of weeks[wi].dates) {
                const dayIdx = date.getDate() - 1;
                const code = codes[dayIdx];
                // 휴일 근로는 S1(연장)이 아니라 S2(휴일)로 정산되므로 추천 대상에서 제외
                const isHoliday = holidaySet.has(date.getDate()) || date.getDay() === weeklyHolidayIdx;
                if (isHoliday) continue;

                const info = getDayInfo(dayIdx);
                const currentDayHours = info.workHours;
                const dayRemaining = Math.max(0, DAILY_MAX_HOURS - currentDayHours);
                const addable = Math.min(dayRemaining, weekRemaining - weekUsed);

                if (addable >= 0.5 && info.isWorkDay) {
                    // 야간 기여: 근무 종료 후 추가 → 종료시각이 22시 이후면 야간/3 기여
                    const st = shiftMap[code];
                    let nightContrib = 0;
                    if (st) {
                        const endHour = parseInt(st.endTime?.split(':')[0] || '18');
                        if (endHour >= 22 || endHour < 6) {
                            nightContrib = 1 / 3; // 추가 1시간당 야간/3
                        }
                    }

                    const dateStr = `${roster.year}-${String(roster.month).padStart(2, '0')}-${String(dayIdx + 1).padStart(2, '0')}`;
                    availableSlots.push({
                        dayIdx,
                        date: dateStr,
                        maxAddable: Math.round(addable * 10) / 10,
                        weekIdx: wi,
                        nightContrib,
                    });
                }
            }
        }

        // 전략별 정렬
        const sortedSlots = [...availableSlots];
        if (strategy === 'focused') {
            // S1 기여 효율이 높은 순 (야간 기여 우선 + 추가 가능 시간 큰 순)
            sortedSlots.sort((a, b) => (b.nightContrib + b.maxAddable) - (a.nightContrib + a.maxAddable));
        } else {
            // 균등: 추가 가능 시간이 작은 순 (여러 날에 분산)
            sortedSlots.sort((a, b) => a.maxAddable - b.maxAddable);
        }

        // 남은 gap만큼 슬롯에 배분
        let remainingGap = emp.gap;
        const allocated: { dayIdx: number; date: string; hours: number }[] = [];
        const weekAddedHours: Record<number, number> = {};

        for (const slot of sortedSlots) {
            if (remainingGap <= 0) break;

            const weekUsedSoFar = weekAddedHours[slot.weekIdx] || 0;
            const weekCap = Math.max(0, WEEKLY_MAX_HOURS - weeklyHours[slot.weekIdx] - weekUsedSoFar);
            const maxHours = Math.min(slot.maxAddable, weekCap);

            if (maxHours < 0.5) continue;

            // S1 기여 추정: 근무일(≥8h 기준)에 얹는 1시간 → 연장 1h + (야간대면 야간/3)
            // (주 40h 미만 주에서는 실제 기여가 이보다 작을 수 있음 — 아래에서 정산 재계산으로 확정)
            const s1PerHour = 1 + slot.nightContrib;
            const neededHours = Math.ceil(remainingGap / s1PerHour * 2) / 2; // 0.5 단위 반올림
            const allocHours = Math.min(neededHours, maxHours);
            const finalHours = strategy === 'balanced'
                ? Math.min(allocHours, 3) // 균등: 1일 최대 3시간
                : allocHours;

            if (finalHours >= 0.5) {
                allocated.push({ dayIdx: slot.dayIdx, date: slot.date, hours: finalHours });
                weekAddedHours[slot.weekIdx] = (weekAddedHours[slot.weekIdx] || 0) + finalHours;
                remainingGap -= finalHours * s1PerHour;
            }
        }

        // 배분안을 시간 가감으로 반영해 정산을 재계산 → 정확한 expectedS1
        // (그리디 배분의 s1PerHour는 추정치라 주 40h 미만 구간 등에서 어긋날 수 있음)
        let expectedS1 = emp.currentS1;
        if (allocated.length > 0) {
            const simOverrides = toSettlementOverrides(empOverrides) ?? {};
            const slotByDay = new Map(availableSlots.map(s => [s.dayIdx, s]));
            for (const a of allocated) {
                const base = getDayInfo(a.dayIdx);
                const inNightZone = (slotByDay.get(a.dayIdx)?.nightContrib ?? 0) > 0;
                simOverrides[a.dayIdx] = {
                    workHours: base.workHours + a.hours,
                    nightHours: base.nightHours + (inNightZone ? a.hours : 0),
                };
            }
            const sim = calculateMonthlySettlement({
                codes,
                year: roster.year,
                month: roster.month,
                shiftTypes,
                settings,
                holidayDays,
                hourOverrides: simOverrides,
            });
            expectedS1 = sim.premiumPay.s1;
        }

        recommendations.push({
            employeeId: emp.employeeId,
            employeeName: emp.employeeName,
            currentS1: emp.currentS1,
            targetS1,
            slots: allocated.sort((a, b) => a.dayIdx - b.dayIdx),
            expectedS1,
            achievable: expectedS1 >= targetS1 - 0.1,
        });
    }

    return { employees: analyses, recommendations, targetS1, strategy };
}
