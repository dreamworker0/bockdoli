/**
 * rosterGenerator.ts
 * 복돌이 — 월간 근무표 자동 생성 모듈
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import type { Pattern, Employee, RosterCell, ShiftType, TeamHolidayAdjust, HolidayAdjustRule } from '../types';
import { CODE_PAID_LEAVE, CODE_OFF, AUTO_GENERATE_MONTHS } from './constants';
import { formatYearMonth } from './dateUtils';
import { getCommonPatternCode, getIndividualPatternCode } from './patternIndexing';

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

/**
 * 근무표의 공휴일(전후일 포함) 셀을 자동 조정
 *
 * 모드 (팀 설정 `Team.holidayAdjust`, 미설정 시 default):
 * - `default`: 공휴일 당일 '주간에만' 근무 → 유급휴가('휴') (최소 1명 보호)
 * - `custom`: 사용자 정의 규칙(dayOffset -1/0/+1) 적용.
 *   당일(0) 규칙 우선 → 전일(-1) → 익일(+1), 셀당 최대 1회 변경,
 *   전후일 대상이 그 자체로 공휴일이면 당일 규칙이 담당하므로 건너뜀.
 *   규칙의 keepMin(최소 유지 인원)만큼 원본 코드 근무자를 남기고 초과분만 변환.
 * - `off`: 조정하지 않음
 *
 * @param roster 생성된 근무표
 * @param holidayDays 공휴일 날짜 배열 (1-based)
 * @param shiftTypes 근무종류 목록
 * @param holidayAdjust 팀별 공휴일 자동조정 설정 (없으면 default 모드)
 * @returns 조정된 근무표 (원본 수정하지 않고 새 객체 반환)
 */
export function adjustForHolidays(
    roster: GeneratedRoster,
    holidayDays: number[],
    shiftTypes: ShiftType[],
    holidayAdjust?: TeamHolidayAdjust,
): GeneratedRoster {
    const mode = holidayAdjust?.mode ?? 'default';
    if (mode === 'off') return roster;

    const holidaySet = new Set(holidayDays);
    const daysInMonth = roster.employees[0]?.days.length ?? 0;

    // 주간에만 근무 코드 (비번·유급휴가 제외) — 최소 인력 보호 대상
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

    // 날짜별 주간 근무자 수 (최소 인력 보호용)
    const dayShiftWorkers: number[] = Array.from({ length: daysInMonth }, (_, d) => {
        let n = 0;
        for (const emp of adjusted.employees) {
            if (dayShiftCodes.has(emp.days[d]?.code || '')) n++;
        }
        return n;
    });

    /** 셀 교체 시도 — 주간 최소 1명 보호. 성공 시 true */
    const applyChange = (empIdx: number, dayIdx: number, replacementCode: string): boolean => {
        const cell = adjusted.employees[empIdx].days[dayIdx];
        const fromDayShift = dayShiftCodes.has(cell.code);
        const toDayShift = dayShiftCodes.has(replacementCode);
        // 주간→주간 변환은 총원이 줄지 않으므로 보호 대상 아님
        if (fromDayShift && !toDayShift) {
            if (dayShiftWorkers[dayIdx] <= 1) return false; // 마지막 1명은 보호
            dayShiftWorkers[dayIdx]--;
        } else if (!fromDayShift && toDayShift) {
            dayShiftWorkers[dayIdx]++;
        }
        adjusted.employees[empIdx].days[dayIdx] = {
            code: replacementCode,
            originalCode: cell.code,
            isManuallyChanged: false,
        };
        return true;
    };

    if (mode === 'default') {
        // 기본 규칙: 공휴일 당일, 주간 근무 → 유급휴가 (최소 1명 유지)
        for (const dayNum of holidaySet) {
            const dayIdx = dayNum - 1;
            if (dayIdx < 0 || dayIdx >= daysInMonth) continue;
            for (let empIdx = 0; empIdx < adjusted.employees.length; empIdx++) {
                const code = adjusted.employees[empIdx].days[dayIdx]?.code;
                if (code && dayShiftCodes.has(code)) {
                    applyChange(empIdx, dayIdx, CODE_PAID_LEAVE);
                }
            }
        }
        return adjusted;
    }

    // 사용자 정의 규칙: 당일(0) → 전일(-1) → 익일(+1) 순으로 적용
    const rules = holidayAdjust?.rules ?? [];
    const changedCells = new Set<string>(); // `${empIdx}:${dayIdx}` — 셀당 최대 1회 변경
    const offsetOrder: (-1 | 0 | 1)[] = [0, -1, 1];
    const sortedHolidays = [...holidaySet].sort((a, b) => a - b);

    // (날짜:원본코드)별 변환 가능 횟수 — 규칙의 keepMin(최소 유지 인원)만큼 남긴다
    const quotas = new Map<string, number>();
    const getQuota = (dayIdx: number, rule: HolidayAdjustRule): number => {
        const qKey = `${dayIdx}:${rule.originalCode}`;
        if (!quotas.has(qKey)) {
            let count = 0;
            for (const emp of adjusted.employees) {
                if (emp.days[dayIdx]?.code === rule.originalCode) count++;
            }
            quotas.set(qKey, Math.max(0, count - (rule.keepMin ?? 0)));
        }
        return quotas.get(qKey)!;
    };

    for (const offset of offsetOrder) {
        const offsetRules = rules.filter(r => r.dayOffset === offset);
        if (offsetRules.length === 0) continue;

        for (const holiday of sortedHolidays) {
            const targetDay = holiday + offset;
            if (targetDay < 1 || targetDay > daysInMonth) continue; // 월 경계 밖
            if (offset !== 0 && holidaySet.has(targetDay)) continue; // 연휴 — 당일 규칙이 담당
            const dayIdx = targetDay - 1;

            for (let empIdx = 0; empIdx < adjusted.employees.length; empIdx++) {
                const key = `${empIdx}:${dayIdx}`;
                if (changedCells.has(key)) continue;

                const code = adjusted.employees[empIdx].days[dayIdx]?.code;
                if (!code || code === CODE_OFF || code === CODE_PAID_LEAVE) continue;

                const rule = offsetRules.find(r => r.originalCode === code);
                if (!rule || rule.replacementCode === code) continue;
                if (getQuota(dayIdx, rule) <= 0) continue; // 최소 유지 인원 보호

                if (applyChange(empIdx, dayIdx, rule.replacementCode)) {
                    changedCells.add(key);
                    quotas.set(`${dayIdx}:${rule.originalCode}`, getQuota(dayIdx, rule) - 1);
                }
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
        const key = formatYearMonth(y, m);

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
