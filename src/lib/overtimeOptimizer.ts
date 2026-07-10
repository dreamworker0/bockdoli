/**
 * overtimeOptimizer.ts
 * 연장근로 최적화 추천 엔진
 *
 * 목표 S1 달성을 위해 주 52h 한도 내에서 최적 연장근로를 추천
 * 순수 함수 — Firebase 의존 없음
 */
import type { ShiftType, TeamSettings, MonthlyRoster, WeekSummary } from '../types';
import {
    calculateMonthlySettlement,
    splitIntoWeeks,
    buildShiftMap,
    getCodeHours,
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
    settings: TeamSettings,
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
    settings: TeamSettings,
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
        const weeks = splitIntoWeeks(roster.year, roster.month, settings.weekStart);

        // 주별 현재 근로시간 계산
        const weeklyHours: number[] = weeks.map(w => {
            let h = 0;
            for (const date of w.dates) {
                const dayIdx = date.getDate() - 1;
                const info = getCodeHours(codes[dayIdx], shiftMap, settings);
                h += info.workHours;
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
                const info = getCodeHours(code, shiftMap, settings);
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

            // S1 기여: 1시간 추가 → 연장 1h + (야간 기여 ? 1/3 h : 0) → S1 기여 = 1 + nightContrib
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

        const totalAdded = allocated.reduce((sum, a) => sum + a.hours, 0);
        const expectedS1 = Math.round((emp.currentS1 + totalAdded) * 100) / 100;

        recommendations.push({
            employeeId: emp.employeeId,
            employeeName: emp.employeeName,
            currentS1: emp.currentS1,
            targetS1,
            slots: allocated.sort((a, b) => a.dayIdx - b.dayIdx),
            expectedS1,
            achievable: remainingGap <= 0.1,
        });
    }

    return { employees: analyses, recommendations, targetS1, strategy };
}
