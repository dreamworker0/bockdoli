/**
 * rosterGenerator.ts
 * 복돌이 — 월간 근무표 자동 생성 모듈
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import type { Pattern, Employee, RosterCell, ShiftType } from '../types';
import { CODE_PAID_LEAVE, CODE_OFF, AUTO_GENERATE_MONTHS } from './constants';

// ═══════════════════════════════════════════
//  MOD 순환 기반 월간 근무표 생성
// ═══════════════════════════════════════════

/**
 * 패턴 시작일로부터 특정 날짜의 오프셋(일수 차이) 계산
 */
function calcDayOffset(startDate: string, targetDate: Date): number {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const target = new Date(targetDate);
    target.setHours(0, 0, 0, 0);
    return Math.floor((target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * 공통형 패턴에서 특정 직원의 특정 날짜 근무코드 조회
 * @param pattern 공통형 패턴 배열 (길이 = totalEmployees × cycleDays)
 * @param employeeIndex 직원 인덱스 (0-based)
 * @param dayOffset 패턴 시작일로부터의 일수 차이
 * @param totalEmployees 전체 직원 수
 * @param fixedRows 고정 행 인덱스 배열 (0-based) — 해당 행의 직원은 순환하지 않음
 */
function getCommonPatternCode(
    pattern: string[],
    employeeIndex: number,
    dayOffset: number,
    totalEmployees: number,
    fixedRows?: number[],
): string {
    if (pattern.length === 0 || totalEmployees === 0) return '';

    const patternLen = pattern.length;
    const cycleDays = patternLen / totalEmployees;

    // cycleDays가 정수가 아니면 기존 순환 방식 fallback
    if (cycleDays !== Math.floor(cycleDays) || cycleDays === 0) {
        const idx = ((dayOffset) % patternLen + patternLen) % patternLen;
        return pattern[Math.floor(idx)] || '';
    }

    const dayInCycle = ((dayOffset % cycleDays) + cycleDays) % cycleDays;

    // fixedRows가 없거나 비어있으면 → 전원 순환 (기존 동작)
    if (!fixedRows || fixedRows.length === 0) {
        const cycleIdx = Math.floor(((dayOffset % patternLen) + patternLen) / cycleDays) % totalEmployees;
        const rowIdx = (employeeIndex + cycleIdx) % totalEmployees;
        return pattern[rowIdx * cycleDays + dayInCycle] || '';
    }

    // 하이브리드: 고정 행 직원은 자기 행만, 나머지는 순환 가능한 행만 순환
    const fixedSet = new Set(fixedRows);

    if (fixedSet.has(employeeIndex)) {
        // 고정 행: 항상 자기 행만 반복
        return pattern[employeeIndex * cycleDays + dayInCycle] || '';
    }

    // 순환 행: 고정 행을 제외한 나머지 행 인덱스
    const rotatingRows = Array.from({ length: totalEmployees }, (_, i) => i)
        .filter(i => !fixedSet.has(i));
    const rotatingCount = rotatingRows.length;
    if (rotatingCount === 0) return '';

    // 이 직원이 순환 그룹에서 몇 번째인지
    const myRotatingIdx = rotatingRows.indexOf(employeeIndex);
    if (myRotatingIdx < 0) return '';

    // 순환 오프셋: cycleDays 주기마다 다음 행으로 이동
    const cycleNumber = Math.floor(((dayOffset % (cycleDays * rotatingCount)) + cycleDays * rotatingCount) / cycleDays) % rotatingCount;
    const rowIdx = rotatingRows[(myRotatingIdx + cycleNumber) % rotatingCount];
    return pattern[rowIdx * cycleDays + dayInCycle] || '';
}

/**
 * 개별형 패턴에서 특정 직원의 특정 날짜 근무코드 조회
 */
function getIndividualPatternCode(
    patternData: string[],
    dayOffset: number,
): string {
    if (!patternData || patternData.length === 0) return '';
    const idx = ((dayOffset % patternData.length) + patternData.length) % patternData.length;
    return patternData[idx] || '';
}

export interface GenerateRosterInput {
    pattern: Pattern;
    employees: Employee[];
    year: number;
    month: number;
}

export interface GeneratedRoster {
    year: number;
    month: number;
    employees: {
        employeeId: string;
        employeeName: string;
        days: RosterCell[];
    }[];
}

/**
 * 패턴 기반 월간 근무표 자동 생성 (MOD 순환)
 */
export function generateMonthlyRoster(input: GenerateRosterInput): GeneratedRoster {
    const { pattern, employees, year, month } = input;
    const daysInMonth = new Date(year, month, 0).getDate();
    const startDate = pattern.startDate || `${year}-01-01`;

    const result: GeneratedRoster = {
        year,
        month,
        employees: [],
    };

    for (let empIdx = 0; empIdx < employees.length; empIdx++) {
        const emp = employees[empIdx];
        const days: RosterCell[] = [];

        for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(year, month - 1, day);
            const dayOffset = calcDayOffset(startDate, date);

            let code: string;

            if (pattern.type === 'common') {
                const patternData = pattern.data as string[];
                code = getCommonPatternCode(patternData, empIdx, dayOffset, employees.length, pattern.fixedRows);
            } else {
                // 개별형
                const individualData = pattern.data as Record<string, string[]>;
                const empPattern = individualData[emp.id] || [];
                code = getIndividualPatternCode(empPattern, dayOffset);
            }

            days.push({ code, originalCode: code });
        }

        result.employees.push({
            employeeId: emp.id,
            employeeName: emp.name,
            days,
        });
    }

    return result;
}

// ═══════════════════════════════════════════
//  공휴일 자동 조정
// ═══════════════════════════════════════════

export interface HolidayAdjustRule {
    /** 공휴일에 이 코드가 배정되면 → 대체 코드로 변경 */
    originalCode: string;
    replacementCode: string;
}

/**
 * 근무표의 공휴일 셀을 자동 조정
 * 기본 규칙: 공휴일에 일반 근무 코드 → 유급휴가('휴')로 변경
 *
 * @param roster 생성된 근무표
 * @param holidayDays 공휴일 날짜 배열 (1-based)
 * @param shiftTypes 근무종류 목록
 * @param customRules 커스텀 조정 규칙 (없으면 기본 규칙 적용)
 * @returns 조정된 근무표 (원본 수정하지 않고 새 객체 반환)
 */
export function adjustForHolidays(
    roster: GeneratedRoster,
    holidayDays: number[],
    shiftTypes: ShiftType[],
    customRules?: HolidayAdjustRule[],
): GeneratedRoster {
    const holidaySet = new Set(holidayDays);

    // 주간에만 근무 코드 (비번·유급휴가 제외)
    const dayShiftCodes = new Set(
        shiftTypes
            .filter(st => st.group === '주간에만' && st.code !== CODE_OFF && st.code !== CODE_PAID_LEAVE)
            .map(st => st.code),
    );



    const adjusted: GeneratedRoster = {
        ...roster,
        employees: roster.employees.map(emp => ({
            ...emp,
            days: [...emp.days],
        })),
    };

    // 공휴일별로 최소 인력 보호 처리
    for (const dayNum of holidaySet) {
        const dayIdx = dayNum - 1;

        // 1) 해당 날의 주간에만(dayShift) 근무자 수 카운트
        //    adjustForHolidays는 '주간에만' 근무만 '휴'로 바꾸므로 해당 그룹만 카운트
        let dayShiftWorkers = 0;

        for (const emp of adjusted.employees) {
            const code = emp.days[dayIdx]?.code || '';
            if (dayShiftCodes.has(code)) dayShiftWorkers++;
        }

        // 2) 각 직원의 근무를 공휴일 조정 (최소 인력 보호)
        for (let empIdx = 0; empIdx < adjusted.employees.length; empIdx++) {
            const cell = adjusted.employees[empIdx].days[dayIdx];
            if (!cell) continue;

            const code = cell.code;
            if (!code || code === CODE_OFF || code === CODE_PAID_LEAVE) continue;

            // 커스텀 규칙
            if (customRules) {
                const rule = customRules.find(r => r.originalCode === code);
                if (rule) {
                    // 커스텀 규칙에서도 주간 최소 인력 보호
                    if (dayShiftCodes.has(code) && dayShiftWorkers <= 1) {
                        continue; // 최소 인력 보호 — 변경하지 않음
                    }
                    adjusted.employees[empIdx].days[dayIdx] = {
                        code: rule.replacementCode,
                        originalCode: code,
                        isManuallyChanged: false,
                    };
                    if (dayShiftCodes.has(code)) dayShiftWorkers--;
                }
                continue;
            }

            // 기본 규칙: 주간 근무 → 유급휴가 (단, 최소 1명은 유지)
            if (dayShiftCodes.has(code)) {
                if (dayShiftWorkers <= 1) continue; // 마지막 1명은 보호
                adjusted.employees[empIdx].days[dayIdx] = {
                    code: CODE_PAID_LEAVE,
                    originalCode: code,
                    isManuallyChanged: false,
                };
                dayShiftWorkers--;
            }
        }
    }

    return adjusted;
}

// ═══════════════════════════════════════════
//  연속 N개월 자동 생성
// ═══════════════════════════════════════════

/**
 * 패턴 기반 연속 N개월 근무표 자동 생성
 * @param months 생성할 개월 수 (기본: AUTO_GENERATE_MONTHS = 3)
 */
export function autoGenerateRosters(
    input: Omit<GenerateRosterInput, 'year' | 'month'>,
    startYear: number,
    startMonth: number,
    months: number = AUTO_GENERATE_MONTHS,
): GeneratedRoster[] {
    const results: GeneratedRoster[] = [];

    for (let i = 0; i < months; i++) {
        let y = startYear;
        let m = startMonth + i;
        while (m > 12) {
            m -= 12;
            y++;
        }

        results.push(generateMonthlyRoster({
            ...input,
            year: y,
            month: m,
        }));
    }

    return results;
}

// ═══════════════════════════════════════════
//  주기(Cycle) 단위 근무표 생성
// ═══════════════════════════════════════════

export interface GenerateCycleInput {
    pattern: Pattern;
    employees: Employee[];
    /** 생성 시작일 (YYYY-MM-DD). 없으면 패턴 시작일 사용 */
    startDate?: string;
    /** 주기 길이 (일). patternCycleAnalysis.analyzePatternCycle()로 계산한 값 */
    cycleLengthDays: number;
    /** 생성할 주기 수 (기본 1) */
    cycleCount?: number;
}

/**
 * 패턴 주기(LCM cycle) 단위로 근무표를 생성하고, 월별로 잘라서 반환한다.
 *
 * 예) 42일 주기 × 2회 = 84일 → startDate 3/7 기준으로
 *     "2026-03" (3/7~3/31), "2026-04" (4/1~4/30), "2026-05" (5/1~5/30) 반환
 *
 * 반환되는 GeneratedRoster[]의 각 요소는 기존 MonthlyRoster와 완전 호환.
 */
export function generateCycleRosters(input: GenerateCycleInput): GeneratedRoster[] {
    const { pattern, employees, cycleLengthDays, cycleCount = 1 } = input;
    const patternStartDate = input.startDate || pattern.startDate || new Date().toISOString().slice(0, 10);
    const totalDays = cycleLengthDays * cycleCount;

    // 시작일 파싱
    const [sy, sm, sd] = patternStartDate.split('-').map(Number);
    const start = new Date(sy, sm - 1, sd);

    // ── 1단계: totalDays분의 날짜별 코드 생성 ──
    // dayData[empIdx][absoluteDayIdx] = RosterCell
    type DayEntry = { date: Date; cell: RosterCell };
    const empDayData: DayEntry[][] = employees.map(() => []);

    for (let d = 0; d < totalDays; d++) {
        const date = new Date(start.getTime());
        date.setDate(start.getDate() + d);
        const dayOffset = calcDayOffset(patternStartDate, date);

        for (let empIdx = 0; empIdx < employees.length; empIdx++) {
            let code: string;

            if (pattern.type === 'common') {
                const patternData = pattern.data as string[];
                code = getCommonPatternCode(patternData, empIdx, dayOffset, employees.length, pattern.fixedRows);
            } else {
                const individualData = pattern.data as Record<string, string[]>;
                const empPattern = individualData[employees[empIdx].id] || [];
                code = getIndividualPatternCode(empPattern, dayOffset);
            }

            empDayData[empIdx].push({ date, cell: { code, originalCode: code } });
        }
    }

    // ── 2단계: 월별로 그룹화 ──
    // "YYYY-MM" → { year, month, empCells: RosterCell[][] }
    const monthMap = new Map<string, { year: number; month: number; empCells: RosterCell[][] }>();

    for (let d = 0; d < totalDays; d++) {
        const date = empDayData[0][d].date;
        const y = date.getFullYear();
        const m = date.getMonth() + 1;
        const key = `${y}-${String(m).padStart(2, '0')}`;

        if (!monthMap.has(key)) {
            monthMap.set(key, {
                year: y,
                month: m,
                empCells: employees.map(() => []),
            });
        }

        const entry = monthMap.get(key)!;
        for (let empIdx = 0; empIdx < employees.length; empIdx++) {
            entry.empCells[empIdx].push(empDayData[empIdx][d].cell);
        }
    }

    // ── 3단계: 월별로 완전한 GeneratedRoster 생성 ──
    // 패턴이 커버하지 않는 날(월 앞뒤)은 빈 코드로 채움
    const results: GeneratedRoster[] = [];

    for (const [, entry] of monthMap) {
        const { year, month, empCells } = entry;
        const daysInMonth = new Date(year, month, 0).getDate();

        // 이 월에서 실제 데이터가 시작되는 날짜 계산
        const firstDate = empDayData[0].find(d =>
            d.date.getFullYear() === year && d.date.getMonth() + 1 === month
        )?.date;
        const firstDay = firstDate ? firstDate.getDate() : 1; // 1-based

        const roster: GeneratedRoster = {
            year,
            month,
            employees: employees.map((emp, empIdx) => {
                const days: RosterCell[] = [];

                for (let day = 1; day <= daysInMonth; day++) {
                    if (day < firstDay || day >= firstDay + empCells[empIdx].length) {
                        // 주기 범위 밖 → 빈 셀
                        days.push({ code: '', originalCode: '' });
                    } else {
                        days.push(empCells[empIdx][day - firstDay]);
                    }
                }

                return {
                    employeeId: emp.id,
                    employeeName: emp.name,
                    days,
                };
            }),
        };

        results.push(roster);
    }

    // 월 순서로 정렬
    results.sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month);

    return results;
}
