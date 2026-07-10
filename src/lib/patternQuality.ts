/**
 * patternQuality.ts
 * 복돌이 — 근무패턴 품질 분석 (가산수당 예측 + 규칙 검증 + 최적화 힌트)
 *
 * 패턴 편집 단계에서 "이 패턴으로 돌리면 직원별 월 가산수당 시수가 얼마이고,
 * 근로기준법 규칙을 위반하는지, 어떻게 조정하면 좋은지"를 미리 보여준다.
 * 엑셀 매뉴얼 부록2의 패턴 설계 노하우(주 52h/연장 12h 한도, 가산시수 20~30h 여유,
 * 주 5회 이내, 야간 균등 등)를 계산으로 제품화한 것.
 *
 * 전부 기존 순수 함수 재사용 — Firebase 의존 없음.
 */

import type { Pattern, Employee, ShiftType, OrgSettings } from '../types';
import { generateCycleRosters } from './rosterGenerator';
import { analyzePatternCycle } from './patternCycleAnalysis';
import { calculateMonthlySettlement } from './settlementCalc';
import { validateRoster } from './validators';
import type { ValidationResult } from '../types';
import { WEEKLY_STANDARD_HOURS, VALIDATION_LEVEL } from './constants';

/** 가산시수 여유 목표 (roster-rules 규칙 4: 비상·교육 대비 ~10h 여유 권장) */
export const PREMIUM_SLACK_TARGET = 10;

export interface EmployeeQuality {
    employeeId: string;
    employeeName: string;
    /** 월 환산 가산수당 지급대상 시수 */
    monthlyS1: number;
    monthlyS2: number;
    monthlyS3: number;
    /** 주당 평균 근로시간 (주기 기준) */
    weeklyAvgHours: number;
    /** 최적화 힌트 (사람이 읽는 문구) */
    hints: string[];
}

export interface PatternQualityResult {
    /** 품질 점수 0~100 */
    score: number;
    /** 뱃지 (충족한 항목) */
    badges: string[];
    /** 완전 주기 일수 */
    cycleLengthDays: number;
    /** 직원별 예측 */
    perEmployee: EmployeeQuality[];
    /** 규칙 위반 (주기를 1개월로 가정하고 검증) */
    violations: ValidationResult[];
    errorCount: number;
    warningCount: number;
    /** 야간근무 간격 표준편차 (낮을수록 균등, 야간 없으면 null) */
    nightGapStdev: number | null;
    /** 직원 간 주말근무 횟수 편차 (max-min, 낮을수록 공평) */
    weekendSpread: number;
}

const WEEKEND_DOWS = new Set([0, 6]); // 일, 토

/**
 * 패턴 품질 분석.
 * @param daysInMonth 월 환산 기준 일수 (기본 30). S1/S2/S3를 "주기당 → 월당"으로 환산할 때 사용.
 * @returns 데이터 부족(직원 0 / 근무종류 0 / 빈 패턴) 시 null
 */
export function analyzePatternQuality(
    pattern: Pattern,
    employees: Employee[],
    shiftTypes: ShiftType[],
    settings: OrgSettings,
    daysInMonth: number = 30,
): PatternQualityResult | null {
    if (employees.length === 0 || shiftTypes.length === 0) return null;

    const cycle = analyzePatternCycle(pattern, employees, shiftTypes);
    if (!cycle || cycle.cycleLengthDays === 0) return null;

    const cycleLengthDays = cycle.cycleLengthDays;

    // ── 1) 주기 1회 분량의 가상 근무표 생성 ──
    const startDate = pattern.startDate || '2017-01-01';
    const rosters = generateCycleRosters({
        pattern,
        employees,
        startDate,
        cycleLengthDays,
        cycleCount: 1,
    });
    if (rosters.length === 0) return null;

    // 주기가 여러 달에 걸칠 수 있으므로, 직원별로 주기 전체 코드열을 하나로 합친다.
    const codesByEmp = new Map<string, string[]>();
    for (const emp of employees) codesByEmp.set(emp.id, []);
    for (const r of rosters) {
        for (const empRoster of r.employees) {
            const arr = codesByEmp.get(empRoster.employeeId);
            if (arr) arr.push(...empRoster.days.map(d => d.code || ''));
        }
    }

    // ── 2) 직원별 월 환산 가산수당 예측 ──
    // 주기를 한 달(daysInMonth)로 스케일링: 주기가 daysInMonth와 다르면 비례 환산.
    const monthScale = daysInMonth / cycleLengthDays;

    const perEmployee: EmployeeQuality[] = [];
    const weekendCounts: number[] = [];
    const shiftMapCodes = new Set(shiftTypes.map(s => s.code));

    for (const emp of employees) {
        const codes = (codesByEmp.get(emp.id) || []).slice(0, cycleLengthDays);
        // 주기를 그대로 한 달치 정산에 넣어 S1/S2/S3를 구하고 월 환산 배수를 곱한다.
        // (휴일은 주기 가상 근무표에 실제 공휴일이 없으므로 0으로 둔다 — 순수 근무 비용만 비교)
        const settlement = calculateMonthlySettlement({
            codes,
            year: 2017,
            month: 1,
            shiftTypes,
            settings,
            holidayDays: [],
        });
        const pp = settlement.premiumPay;

        const cycleStat = cycle.perEmployee.find(e => e.employeeId === emp.id);
        const weeklyAvg = cycleStat?.weeklyAvgHours ?? 0;

        // 주말근무 횟수 (주기 내)
        let weekendWork = 0;
        for (let i = 0; i < codes.length; i++) {
            const code = codes[i];
            if (!code || !shiftMapCodes.has(code)) continue;
            const dow = new Date(2017, 0, 1 + i).getDay();
            if (WEEKEND_DOWS.has(dow)) weekendWork++;
        }
        weekendCounts.push(weekendWork);

        const monthlyS1 = round2(pp.s1 * monthScale);
        const monthlyS2 = round2(pp.s2 * monthScale);
        const monthlyS3 = round2(pp.s3 * monthScale);

        // ── 최적화 힌트 (매뉴얼 노하우 계산화) ──
        const hints: string[] = [];
        if (weeklyAvg > 0 && weeklyAvg < WEEKLY_STANDARD_HOURS) {
            hints.push(`주당 평균 ${weeklyAvg}h — 40h 미만이라 지도점검에서 채우라 할 수 있습니다. 근무를 추가해도 연장수당(S1)은 늘지 않습니다.`);
        }
        if (weeklyAvg >= 50) {
            hints.push(`주당 평균 ${weeklyAvg}h — 근무가 많습니다. 근무 하나를 빼면 연장수당 시수가 줄어듭니다.`);
        }
        if (monthlyS1 > 40) {
            hints.push(`월 연장수당 시수 ${monthlyS1}h가 40h를 초과합니다. 근무종류 시간을 줄이거나 근무를 빼는 편이 좋습니다.`);
        }

        perEmployee.push({
            employeeId: emp.id,
            employeeName: emp.name,
            monthlyS1,
            monthlyS2,
            monthlyS3,
            weeklyAvgHours: weeklyAvg,
            hints,
        });
    }

    // ── 3) 규칙 검증 (주기 첫 달 근무표로) ──
    // generateCycleRosters의 첫 달 조각을 그대로 validateRoster에 넣는다.
    const violations: ValidationResult[] = [];
    for (const r of rosters) {
        const res = validateRoster({
            roster: r,
            shiftTypes,
            settings,
            holidayDays: [],
        });
        violations.push(...res);
    }
    const errorCount = violations.filter(v => v.level === VALIDATION_LEVEL.ERROR).length;
    const warningCount = violations.filter(v => v.level === VALIDATION_LEVEL.WARNING).length;

    // ── 4) 야간근무 간격 균등성 (전 직원 야간일 간격의 표준편차) ──
    const nightGapStdev = calcNightGapStdev(codesByEmp, employees, shiftTypes, cycleLengthDays);

    // ── 5) 주말근무 공평성 (직원 간 편차) ──
    const weekendSpread = weekendCounts.length > 0
        ? Math.max(...weekendCounts) - Math.min(...weekendCounts)
        : 0;

    // ── 6) 점수 & 뱃지 ──
    const score = Math.max(0, 100 - errorCount * 20 - warningCount * 5);
    const badges: string[] = [];
    if (errorCount === 0) badges.push('법정 준수');
    const maxS1 = Math.max(0, ...perEmployee.map(e => e.monthlyS1));
    if (maxS1 <= 40 - PREMIUM_SLACK_TARGET) badges.push('수당 여유');
    if (nightGapStdev !== null && nightGapStdev <= 1) badges.push('야간 균등');
    if (weekendSpread <= 1) badges.push('주말 공평');

    return {
        score,
        badges,
        cycleLengthDays,
        perEmployee,
        violations,
        errorCount,
        warningCount,
        nightGapStdev,
        weekendSpread,
    };
}

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

/** 전 직원 야간근무일 간격의 표준편차 (야간 없으면 null) */
function calcNightGapStdev(
    codesByEmp: Map<string, string[]>,
    employees: Employee[],
    shiftTypes: ShiftType[],
    cycleLengthDays: number,
): number | null {
    const nightCodes = new Set(shiftTypes.filter(s => s.nightHours > 0).map(s => s.code));
    if (nightCodes.size === 0) return null;

    const gaps: number[] = [];
    for (const emp of employees) {
        const codes = (codesByEmp.get(emp.id) || []).slice(0, cycleLengthDays);
        const nightDays: number[] = [];
        for (let i = 0; i < codes.length; i++) {
            if (nightCodes.has(codes[i])) nightDays.push(i);
        }
        for (let i = 1; i < nightDays.length; i++) {
            gaps.push(nightDays[i] - nightDays[i - 1]);
        }
    }
    if (gaps.length === 0) return null;

    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const variance = gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length;
    return round2(Math.sqrt(variance));
}
