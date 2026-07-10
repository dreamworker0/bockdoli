/**
 * validators.ts
 * 복돌이 — 근무표 검증 엔진 (12가지 규칙)
 *
 * 순수 함수만 — Firebase 의존 없음
 */

import type { ShiftType, TeamSettings, ValidationResult } from '../types';
import type { GeneratedRoster } from './rosterGenerator';
import {
    WEEKLY_MAX_HOURS,
    WEEKLY_MAX_OVERTIME,
    WEEKLY_STANDARD_HOURS,
    CODE_OFF,
    CODE_PAID_LEAVE,
    WEEK_DAYS,
    VALIDATION_LEVEL,
} from './constants';
import { splitIntoWeeks, buildShiftMap, getCodeHours } from './settlementCalc';
import { calcLegalBreak, calcTotalSpan, parseTime } from './calculations';

// ═══════════════════════════════════════════
//  근무표 전체 검증
// ═══════════════════════════════════════════

export interface ValidateInput {
    roster: GeneratedRoster;
    shiftTypes: ShiftType[];
    settings: TeamSettings;
    holidayDays: number[];
}

/**
 * 근무표 전체에 대해 12가지 규칙 검증 실행
 * @returns 검증 결과 배열 (위반 없으면 빈 배열)
 */
export function validateRoster(input: ValidateInput): ValidationResult[] {
    const { roster, shiftTypes, settings, holidayDays: _holidayDays } = input;
    const results: ValidationResult[] = [];
    const shiftMap = buildShiftMap(shiftTypes);
    const weeks = splitIntoWeeks(roster.year, roster.month, settings.weekStart);

    for (let empIdx = 0; empIdx < roster.employees.length; empIdx++) {
        const emp = roster.employees[empIdx];
        const codes = emp.days.map(d => d.code);

        // ── 주차별 검증 ──
        for (const week of weeks) {
            let weekHours = 0;
            let weekWorkDays = 0;

            for (const date of week.dates) {
                const dayIdx = date.getDate() - 1;
                const code = codes[dayIdx] || '';
                const h = getCodeHours(code, shiftMap, settings);
                weekHours += h.workHours;
                if (h.isWorkDay) weekWorkDays++;
            }

            const weekOvertime = Math.max(0, weekHours - WEEKLY_STANDARD_HOURS);

            // 규칙 1: 주 52시간 초과
            if (weekHours > WEEKLY_MAX_HOURS) {
                results.push({
                    level: VALIDATION_LEVEL.ERROR,
                    ruleId: 1,
                    message: `주 ${week.weekIndex + 1}: 주 52시간 초과 (${weekHours.toFixed(1)}h)`,
                    employeeIndex: empIdx,
                    weekIndex: week.weekIndex,
                });
            }

            // 규칙 2: 연장근로 12시간 초과
            if (weekOvertime > WEEKLY_MAX_OVERTIME) {
                results.push({
                    level: VALIDATION_LEVEL.ERROR,
                    ruleId: 2,
                    message: `주 ${week.weekIndex + 1}: 연장근로 12시간 초과 (${weekOvertime.toFixed(1)}h)`,
                    employeeIndex: empIdx,
                    weekIndex: week.weekIndex,
                });
            }

            // 규칙 4: 주 40시간 미만
            if (weekHours > 0 && weekHours < WEEKLY_STANDARD_HOURS && weekWorkDays > 0) {
                results.push({
                    level: VALIDATION_LEVEL.WARNING,
                    ruleId: 4,
                    message: `주 ${week.weekIndex + 1}: 주 40시간 미만 (${weekHours.toFixed(1)}h)`,
                    employeeIndex: empIdx,
                    weekIndex: week.weekIndex,
                });
            }

            // 규칙 6: 주 6회 이상 근무
            if (weekWorkDays >= 6) {
                results.push({
                    level: VALIDATION_LEVEL.WARNING,
                    ruleId: 6,
                    message: `주 ${week.weekIndex + 1}: 주 ${weekWorkDays}일 근무`,
                    employeeIndex: empIdx,
                    weekIndex: week.weekIndex,
                });
            }
        }

        // ── 일별 검증 ──
        const daysInMonth = codes.length;
        let consecutiveWorkDays = 0;

        for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
            const code = codes[dayIdx] || '';
            const st = shiftMap[code];
            const { isWorkDay } = getCodeHours(code, shiftMap, settings);

            // 연속근무일 추적
            if (isWorkDay) {
                consecutiveWorkDays++;
            } else {
                consecutiveWorkDays = 0;
            }

            // 규칙 3: 법정휴게 미달 (비번·유급휴가 제외)
            if (st && code !== CODE_OFF && code !== CODE_PAID_LEAVE) {
                const totalSpan = calcTotalSpan(st.startTime, st.endTime);
                const legalBreak = calcLegalBreak(totalSpan);
                if (st.breakHours < legalBreak) {
                    results.push({
                        level: VALIDATION_LEVEL.ERROR,
                        ruleId: 3,
                        message: `${dayIdx + 1}일: 법정휴게 미달 (${st.breakHours}h < ${legalBreak}h)`,
                        employeeIndex: empIdx,
                        dayIndex: dayIdx,
                    });
                }
            }

            // 규칙 5: 6일 연속근무
            if (consecutiveWorkDays >= 6) {
                results.push({
                    level: VALIDATION_LEVEL.WARNING,
                    ruleId: 5,
                    message: `${dayIdx + 1}일: ${consecutiveWorkDays}일 연속근무`,
                    employeeIndex: empIdx,
                    dayIndex: dayIdx,
                });
            }

            // 규칙 7: 근무간 휴식 11h 미만 (비번·유급휴가 제외)
            if (dayIdx > 0 && st && code !== CODE_OFF && code !== CODE_PAID_LEAVE) {
                const prevCode = codes[dayIdx - 1];
                const prevSt = shiftMap[prevCode];
                if (prevSt && prevCode !== CODE_OFF && prevCode !== CODE_PAID_LEAVE) {
                    let prevEnd = parseTime(prevSt.endTime);
                    const prevStart = parseTime(prevSt.startTime);
                    // 익일 넘김 처리: 퇴근이 출근보다 이르면 +24
                    if (prevEnd <= prevStart) prevEnd += 24;
                    // 다음날 출근 시각 (전날 기준 +24)
                    const currStart = parseTime(st.startTime) + 24;
                    const rest = currStart - prevEnd;

                    if (rest < 11) {
                        results.push({
                            level: VALIDATION_LEVEL.WARNING,
                            ruleId: 7,
                            message: `${dayIdx + 1}일: 근무간 휴식 ${rest.toFixed(1)}h (11h 미만)`,
                            employeeIndex: empIdx,
                            dayIndex: dayIdx,
                        });
                    }
                }
            }

            // 규칙 8: 만근→조근 연결 (야간포함→주간에만, 퇴근 늦고 출근 이른 패턴)
            if (dayIdx > 0 && st && code !== CODE_OFF && code !== CODE_PAID_LEAVE) {
                const prevCode = codes[dayIdx - 1];
                const prevSt = shiftMap[prevCode];
                if (prevSt && prevCode !== CODE_OFF && prevCode !== CODE_PAID_LEAVE && prevSt.group === '야간포함' && st.group === '주간에만') {
                    const prevEnd = parseTime(prevSt.endTime);
                    const currStart = parseTime(st.startTime);
                    // 전날 야간(22시 이후 퇴근) → 당일 조근(9시 이전 출근)
                    if ((prevEnd >= 22 || prevEnd <= 6) && currStart <= 9) {
                        results.push({
                            level: VALIDATION_LEVEL.WARNING,
                            ruleId: 8,
                            message: `${dayIdx + 1}일: 만근→조근 연결 (${prevSt.code}→${st.code})`,
                            employeeIndex: empIdx,
                            dayIndex: dayIdx,
                        });
                    }
                }
            }

            // 규칙 9: 야간→주간 연결
            if (dayIdx > 0 && st) {
                const prevCode = codes[dayIdx - 1];
                const prevSt = shiftMap[prevCode];
                if (prevSt && prevSt.nightHours > 0 && st.nightHours === 0 && st.code !== CODE_OFF && st.code !== CODE_PAID_LEAVE) {
                    const prevEnd = parseTime(prevSt.endTime);
                    if (prevEnd <= 6 || prevEnd >= 22) {
                        results.push({
                            level: VALIDATION_LEVEL.WARNING,
                            ruleId: 9,
                            message: `${dayIdx + 1}일: 야간→주간 연결 (${prevSt.code}→${st.code})`,
                            employeeIndex: empIdx,
                            dayIndex: dayIdx,
                        });
                    }
                }
            }
        }

        // 규칙 10: 야간근무 간격 불균등
        const nightDays: number[] = [];
        for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
            const st = shiftMap[codes[dayIdx]];
            if (st && st.nightHours > 0) nightDays.push(dayIdx);
        }
        if (nightDays.length >= 3) {
            const gaps: number[] = [];
            for (let i = 1; i < nightDays.length; i++) {
                gaps.push(nightDays[i] - nightDays[i - 1]);
            }
            const avgGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
            const hasUneven = gaps.some(g => Math.abs(g - avgGap) > avgGap * 0.5);
            if (hasUneven) {
                results.push({
                    level: VALIDATION_LEVEL.INFO,
                    ruleId: 10,
                    message: '야간근무 간격 불균등',
                    employeeIndex: empIdx,
                    detail: `간격: [${gaps.join(', ')}]일`,
                });
            }
        }
    }

    // 규칙 11: 시간대별 인력 부족 — 24시간 커버리지 검증 (전체 직원 대상)
    const daysInMonth = new Date(roster.year, roster.month, 0).getDate();
    for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
        const date = new Date(roster.year, roster.month - 1, dayIdx + 1);
        const dow = date.getDay();

        let dayShiftCount = 0;   // 주간 시간대 커버 인원
        let nightShiftCount = 0; // 야간 시간대 커버 인원

        for (const emp of roster.employees) {
            const code = emp.days[dayIdx]?.code || '';
            const st = shiftMap[code];
            if (!st || code === CODE_OFF || code === CODE_PAID_LEAVE) continue;

            if (st.group === '주간에만') {
                dayShiftCount++;
            } else if (st.group === '야간포함') {
                dayShiftCount++;
                nightShiftCount++;
            }
        }

        if (dayShiftCount === 0 && roster.employees.length > 0) {
            results.push({
                level: VALIDATION_LEVEL.WARNING,
                ruleId: 11,
                message: `${dayIdx + 1}일(${WEEK_DAYS[dow]}): 주간 근무 인력 없음`,
                dayIndex: dayIdx,
            });
        }

        if (nightShiftCount === 0 && roster.employees.length > 0) {
            results.push({
                level: VALIDATION_LEVEL.WARNING,
                ruleId: 11,
                message: `${dayIdx + 1}일(${WEEK_DAYS[dow]}): 야간 근무 인력 없음`,
                dayIndex: dayIdx,
            });
        }
    }

    // 규칙 12: 패턴 주기와 인원 불일치 (패턴 정보가 없으므로 여기서는 스킵)
    // 이 규칙은 패턴 편집기에서 별도 검증

    return results;
}
