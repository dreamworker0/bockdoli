/**
 * patternCycleAnalysis.ts
 * 복돌이 — 패턴 주기(LCM) 분석 및 균질성 통계 모듈
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import type { Pattern, Employee, ShiftType } from '../types';

// ═══════════════════════════════════════════
//  GCD / LCM 기본 연산
// ═══════════════════════════════════════════

/** 최대공약수 (Greatest Common Divisor) */
export function gcd(a: number, b: number): number {
    a = Math.abs(Math.floor(a));
    b = Math.abs(Math.floor(b));
    while (b > 0) {
        [a, b] = [b, a % b];
    }
    return a;
}

/** 최소공배수 (Least Common Multiple) */
export function lcm(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    return Math.abs(Math.floor(a) * Math.floor(b)) / gcd(a, b);
}

/** 여러 수의 LCM */
export function lcmArray(nums: number[]): number {
    if (nums.length === 0) return 0;
    return nums.reduce((acc, n) => lcm(acc, n));
}

// ═══════════════════════════════════════════
//  패턴 주기 분석
// ═══════════════════════════════════════════

export interface CycleEmployeeStat {
    employeeId: string;
    employeeName: string;
    /** 근무 코드별 횟수 (예: { '조': 10, '반': 10, '야': 5, '비': 10 }) */
    shiftCounts: Record<string, number>;
    /** 주기 내 총 실근로 시간 */
    totalHours: number;
    /** 주기 내 총 야간 시간 */
    totalNightHours: number;
    /** 주당 평균 실근로 시간 */
    weeklyAvgHours: number;
}

export interface PatternCycleInfo {
    /** 완전 주기 일수 */
    cycleLengthDays: number;
    /** 패턴 단위 길이 (공통형: data.length / 인원, 개별형: 각 패턴 길이의 LCM) */
    patternUnitDays: number;
    /** 주기를 주 단위로 환산 */
    cycleWeeks: number;
    /** 직원별 통계 */
    perEmployee: CycleEmployeeStat[];
    /** 모든 직원의 주당 평균 시간이 동일한지 */
    isUniform: boolean;
    /** 대표 주당 평균 시간 (균질 시) */
    weeklyAvgHours: number;
}

/**
 * 공통형 패턴의 cycleDays(패턴 단위 길이) 계산
 */
function getCommonCycleDays(patternData: string[], employeeCount: number): number {
    if (employeeCount === 0 || patternData.length === 0) return 0;
    const cycleDays = patternData.length / employeeCount;
    // 정수가 아니면 전체 패턴 길이를 단위로 사용
    return Number.isInteger(cycleDays) && cycleDays > 0 ? cycleDays : patternData.length;
}

/**
 * 패턴 주기 분석 — 공통형/개별형 모두 지원
 *
 * @param pattern 패턴 데이터
 * @param employees 팀 소속 직원 목록
 * @param shiftTypes 근무종류 목록
 * @returns 주기 분석 결과 (데이터 부족 시 null)
 */
export function analyzePatternCycle(
    pattern: Pattern,
    employees: Employee[],
    shiftTypes: ShiftType[],
): PatternCycleInfo | null {
    if (employees.length === 0) return null;

    // 근무코드 → 실근로시간 맵
    const hoursMap = new Map<string, number>();
    const nightMap = new Map<string, number>();
    for (const st of shiftTypes) {
        hoursMap.set(st.code, st.actualWorkHours);
        nightMap.set(st.code, st.nightHours);
    }

    let cycleLengthDays: number;
    let patternUnitDays: number;
    const perEmployee: CycleEmployeeStat[] = [];

    if (pattern.type === 'common') {
        // ── 공통형 ──
        const data = pattern.data as string[];
        if (!Array.isArray(data) || data.length === 0) return null;

        const cycleDays = getCommonCycleDays(data, employees.length);
        if (cycleDays === 0) return null;

        patternUnitDays = cycleDays;

        // fixedRows가 있으면 순환 직원 수만으로 LCM 계산
        const fixedSet = new Set(pattern.fixedRows || []);
        const rotatingCount = employees.length - fixedSet.size;

        if (rotatingCount <= 0) {
            // 모든 직원 고정 → 주기 = 패턴 단위
            cycleLengthDays = cycleDays;
        } else {
            // MOD 시프트: cycleDays마다 다음 행으로 이동 × rotatingCount개 행
            cycleLengthDays = cycleDays * rotatingCount;
        }

        // 각 직원의 주기 내 근무 통계 계산
        for (let empIdx = 0; empIdx < employees.length; empIdx++) {
            const emp = employees[empIdx];
            const shiftCounts: Record<string, number> = {};
            let totalHours = 0;
            let totalNightHours = 0;

            for (let day = 0; day < cycleLengthDays; day++) {
                const code = getCommonCode(data, empIdx, day, employees.length, pattern.fixedRows);
                if (code) {
                    shiftCounts[code] = (shiftCounts[code] || 0) + 1;
                    totalHours += hoursMap.get(code) || 0;
                    totalNightHours += nightMap.get(code) || 0;
                }
            }

            const cycleWeeks = cycleLengthDays / 7;
            perEmployee.push({
                employeeId: emp.id,
                employeeName: emp.name,
                shiftCounts,
                totalHours,
                totalNightHours,
                weeklyAvgHours: cycleWeeks > 0 ? Math.round((totalHours / cycleWeeks) * 100) / 100 : 0,
            });
        }
    } else {
        // ── 개별형 ──
        const data = pattern.data as Record<string, string[]>;
        const lengths: number[] = [];

        for (const emp of employees) {
            const empPattern = data[emp.id];
            if (empPattern && empPattern.length > 0) {
                lengths.push(empPattern.length);
            }
        }

        if (lengths.length === 0) return null;
        patternUnitDays = lcmArray(lengths);
        cycleLengthDays = patternUnitDays; // 개별형은 각자 패턴이므로 LCM이 곧 주기

        for (const emp of employees) {
            const empPattern = data[emp.id] || [];
            const shiftCounts: Record<string, number> = {};
            let totalHours = 0;
            let totalNightHours = 0;

            if (empPattern.length === 0) {
                perEmployee.push({
                    employeeId: emp.id,
                    employeeName: emp.name,
                    shiftCounts: {},
                    totalHours: 0,
                    totalNightHours: 0,
                    weeklyAvgHours: 0,
                });
                continue;
            }

            for (let day = 0; day < cycleLengthDays; day++) {
                const code = empPattern[day % empPattern.length];
                if (code) {
                    shiftCounts[code] = (shiftCounts[code] || 0) + 1;
                    totalHours += hoursMap.get(code) || 0;
                    totalNightHours += nightMap.get(code) || 0;
                }
            }

            const cycleWeeks = cycleLengthDays / 7;
            perEmployee.push({
                employeeId: emp.id,
                employeeName: emp.name,
                shiftCounts,
                totalHours,
                totalNightHours,
                weeklyAvgHours: cycleWeeks > 0 ? Math.round((totalHours / cycleWeeks) * 100) / 100 : 0,
            });
        }
    }

    const cycleWeeks = cycleLengthDays / 7;

    // 균질성 판정: 모든 직원의 weeklyAvgHours가 동일한지
    const avgHours = perEmployee.map(e => e.weeklyAvgHours);
    const isUniform = avgHours.length > 0 && avgHours.every(h => h === avgHours[0]);

    return {
        cycleLengthDays,
        patternUnitDays,
        cycleWeeks: Math.round(cycleWeeks * 100) / 100,
        perEmployee,
        isUniform,
        weeklyAvgHours: isUniform && avgHours.length > 0 ? avgHours[0] : 0,
    };
}

// ═══════════════════════════════════════════
//  내부 헬퍼 — rosterGenerator.ts의 로직 축소 복사
//  (rosterGenerator에서 export하면 순환 의존 위험이 있으므로 독립 구현)
// ═══════════════════════════════════════════

function getCommonCode(
    pattern: string[],
    employeeIndex: number,
    dayOffset: number,
    totalEmployees: number,
    fixedRows?: number[],
): string {
    if (pattern.length === 0 || totalEmployees === 0) return '';

    const patternLen = pattern.length;
    const cycleDays = patternLen / totalEmployees;

    if (cycleDays !== Math.floor(cycleDays) || cycleDays === 0) {
        const idx = ((dayOffset) % patternLen + patternLen) % patternLen;
        return pattern[Math.floor(idx)] || '';
    }

    const dayInCycle = ((dayOffset % cycleDays) + cycleDays) % cycleDays;

    if (!fixedRows || fixedRows.length === 0) {
        const cycleIdx = Math.floor(((dayOffset % patternLen) + patternLen) / cycleDays) % totalEmployees;
        const rowIdx = (employeeIndex + cycleIdx) % totalEmployees;
        return pattern[rowIdx * cycleDays + dayInCycle] || '';
    }

    const fixedSet = new Set(fixedRows);

    if (fixedSet.has(employeeIndex)) {
        return pattern[employeeIndex * cycleDays + dayInCycle] || '';
    }

    const rotatingRows = Array.from({ length: totalEmployees }, (_, i) => i)
        .filter(i => !fixedSet.has(i));
    const rotatingCount = rotatingRows.length;
    if (rotatingCount === 0) return '';

    const myRotatingIdx = rotatingRows.indexOf(employeeIndex);
    if (myRotatingIdx < 0) return '';

    const cycleNumber = Math.floor(((dayOffset % (cycleDays * rotatingCount)) + cycleDays * rotatingCount) / cycleDays) % rotatingCount;
    const rowIdx = rotatingRows[(myRotatingIdx + cycleNumber) % rotatingCount];
    return pattern[rowIdx * cycleDays + dayInCycle] || '';
}
