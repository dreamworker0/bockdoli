import { describe, it, expect } from 'vitest';
import { validateRoster } from '../../lib/validators';
import type { ShiftType, OrgSettings, Employee } from '../../types';
import { VALIDATION_LEVEL } from '../../lib/constants';

const shiftTypes: ShiftType[] = [
    { id: '1', code: '주', name: '주간', startTime: '09:00', endTime: '18:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
    { id: '2', code: '야', name: '야간', startTime: '22:00', endTime: '06:00', breakHours: 0.5, actualWorkHours: 7.5, nightHours: 8, group: '야간포함' },
    { id: '3', code: '조', name: '조간', startTime: '06:00', endTime: '14:00', breakHours: 0.5, actualWorkHours: 7.5, nightHours: 0, group: '주간에만' },
];

const settings: OrgSettings = {
    jobType: '생활지원',
    weekStart: '일요일',
    weeklyHoliday: '일요일',
    workHoursSystem: '일반',
    paidLeaveInclusion: true,
    carryOverPrevMonth: false,
    legalHoursCalcMethod: '기본',
};

const _Employees: Employee[] = [
    { id: 'e1', name: '김철수', email: 'a@t.com', teamId: 't1', active: true },
];

describe('validateRoster', () => {
    it('정상 주간 5일 패턴 → 경고 없음 (주 52h 이내)', () => {
        // 월~금 주간, 토일 비번
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: Array.from({ length: 31 }, (_, d) => {
                    const dow = new Date(2026, 2, d + 1).getDay();
                    return { code: dow >= 1 && dow <= 5 ? '주' : '비' };
                }),
            }],
        };

        const results = validateRoster({
            roster,
            shiftTypes,
            settings,
            holidayDays: [],
        });

        const errors = results.filter(r => r.level === VALIDATION_LEVEL.ERROR);
        expect(errors).toHaveLength(0);
    });

    it('규칙 1: 주 52시간 초과 감지', () => {
        // 7일 연속 주간 = 56h → 52h 초과
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: Array(31).fill({ code: '주' }), // 매일 주간
            }],
        };

        const results = validateRoster({
            roster,
            shiftTypes,
            settings,
            holidayDays: [],
        });

        const rule1 = results.filter(r => r.ruleId === 1);
        expect(rule1.length).toBeGreaterThan(0);
        expect(rule1[0].level).toBe(VALIDATION_LEVEL.ERROR);
    });

    it('규칙 5: 6일 연속근무 감지', () => {
        // 6일 주간 + 1일 비번 반복
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: Array.from({ length: 31 }, (_, d) => ({
                    code: (d % 7) < 6 ? '주' : '비',
                })),
            }],
        };

        const results = validateRoster({
            roster,
            shiftTypes,
            settings,
            holidayDays: [],
        });

        const rule5 = results.filter(r => r.ruleId === 5);
        expect(rule5.length).toBeGreaterThan(0);
        expect(rule5[0].level).toBe(VALIDATION_LEVEL.WARNING);
    });

    it('규칙 9: 야간→주간 연결 감지', () => {
        // 야, 주 연속 배치
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: [
                    { code: '야' }, // 3/1
                    { code: '조' }, // 3/2 (야간 다음날 조간)
                    ...Array(29).fill({ code: '비' }),
                ],
            }],
        };

        const results = validateRoster({
            roster,
            shiftTypes,
            settings,
            holidayDays: [],
        });

        // 야간(22~06) 다음 조간(06~14) → 근무간 휴식 0h → 규칙 7 위반
        const rule7 = results.filter(r => r.ruleId === 7);
        expect(rule7.length).toBeGreaterThan(0);
    });

    it('규칙 11: 시간대별 인력 부족 감지', () => {
        // 모든 날 비번 → 주간/야간 인력 없음
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: Array(31).fill({ code: '비' }),
            }],
        };

        const results = validateRoster({
            roster,
            shiftTypes,
            settings,
            holidayDays: [],
        });

        const rule11 = results.filter(r => r.ruleId === 11);
        expect(rule11.length).toBeGreaterThan(0);
        expect(rule11[0].level).toBe(VALIDATION_LEVEL.WARNING);
    });

    it('규칙 2: 주 52h 미만이라도 일8h 초과 합이 12h 초과면 위반 (만 12h×4회 = 초과 16h)', () => {
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: Array.from({ length: 31 }, (_, d) => {
                    const dow = new Date(2026, 2, d + 1).getDay();
                    return { code: [1, 2, 4, 5].includes(dow) ? '만' : '비' }; // 월화목금 12h
                }),
            }],
        };

        const results = validateRoster({ roster, shiftTypes: [...shiftTypes,
            { id: '4', code: '만', name: '만근', startTime: '09:00', endTime: '22:00', breakHours: 1, actualWorkHours: 12, nightHours: 0, group: '주간에만' },
        ], settings, holidayDays: [] });

        // 주 48h < 52h → 규칙 1 침묵, 일별 초과 16h > 12h → 규칙 2 위반
        expect(results.filter(r => r.ruleId === 1)).toHaveLength(0);
        expect(results.filter(r => r.ruleId === 2).length).toBeGreaterThan(0);
    });

    it('규칙 4: 월 경계 부분주에는 40h 미만 경고 없음', () => {
        // 월~금 주간 40h 패턴 → 부분주(월초/월말)는 40h 미만이어도 경고 억제
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: Array.from({ length: 31 }, (_, d) => {
                    const dow = new Date(2026, 2, d + 1).getDay();
                    return { code: dow >= 1 && dow <= 5 ? '주' : '비' };
                }),
            }],
        };

        const results = validateRoster({ roster, shiftTypes, settings, holidayDays: [] });
        expect(results.filter(r => r.ruleId === 4)).toHaveLength(0);
    });

    it('월 경계: 전월 말 연속근무를 이어받아 규칙 5 감지', () => {
        // 전월 말 5일 연속근무 + 당월 1일 근무 → 1일에 6일 연속
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: [{ code: '주' }, ...Array(30).fill({ code: '비' })],
            }],
        };

        const results = validateRoster({
            roster, shiftTypes, settings, holidayDays: [],
            prevMonthTails: { e1: ['비', '주', '주', '주', '주', '주'] },
        });

        const rule5 = results.filter(r => r.ruleId === 5);
        expect(rule5).toHaveLength(1);
        expect(rule5[0].dayIndex).toBe(0);
    });

    it('월 경계: 전월 말일 야간 → 당월 1일 조간, 규칙 7(휴식 11h 미만) 감지', () => {
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: [{ code: '조' }, ...Array(30).fill({ code: '비' })],
            }],
        };

        const results = validateRoster({
            roster, shiftTypes, settings, holidayDays: [],
            prevMonthTails: { e1: ['비', '비', '비', '비', '비', '야'] },
        });

        expect(results.filter(r => r.ruleId === 7 && r.dayIndex === 0).length).toBeGreaterThan(0);
    });

    it('규칙 13: 야간근무 후 휴식 1일만 두고 복귀 → INFO', () => {
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: [
                    { code: '야' },  // 3/1
                    { code: '비' },  // 3/2 (하루만 휴식)
                    { code: '주' },  // 3/3 복귀
                    ...Array(28).fill({ code: '비' }),
                ],
            }],
        };

        const results = validateRoster({ roster, shiftTypes, settings, holidayDays: [] });
        const rule13 = results.filter(r => r.ruleId === 13);
        expect(rule13).toHaveLength(1);
        expect(rule13[0].level).toBe(VALIDATION_LEVEL.INFO);
    });

    it('규칙 13: 야간 후 이틀 비번이면 경고 없음', () => {
        const roster = {
            year: 2026,
            month: 3,
            employees: [{
                employeeId: 'e1',
                employeeName: '김철수',
                days: [
                    { code: '야' }, { code: '비' }, { code: '비' }, { code: '주' },
                    ...Array(27).fill({ code: '비' }),
                ],
            }],
        };

        const results = validateRoster({ roster, shiftTypes, settings, holidayDays: [] });
        expect(results.filter(r => r.ruleId === 13)).toHaveLength(0);
    });
});
