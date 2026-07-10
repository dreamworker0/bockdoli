import { describe, it, expect } from 'vitest';
import { analyzePatternQuality, PREMIUM_SLACK_TARGET } from '../../lib/patternQuality';
import type { Pattern, Employee, ShiftType, OrgSettings } from '../../types';

const shiftTypes: ShiftType[] = [
    { id: '1', code: '주', name: '주간', startTime: '09:00', endTime: '18:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
    { id: '2', code: '야', name: '야간', startTime: '22:00', endTime: '06:00', breakHours: 0.5, actualWorkHours: 7.5, nightHours: 8, group: '야간포함' },
    { id: '3', code: '비', name: '비번', startTime: '00:00', endTime: '00:00', breakHours: 0, actualWorkHours: 0, nightHours: 0, group: '주간에만' },
];

const settings: OrgSettings = {
    jobType: '교대직',
    weekStart: '일요일',
    weeklyHoliday: '일요일',
    workHoursSystem: '일반',
    paidLeaveInclusion: true,
    carryOverPrevMonth: false,
    legalHoursCalcMethod: '역일수',
};

function makeEmployees(count: number): Employee[] {
    return Array.from({ length: count }, (_, i) => ({
        id: `e${i + 1}`,
        name: `직원${i + 1}`,
        email: `e${i + 1}@test.com`,
        teamId: 't1',
        active: true,
    }));
}

describe('analyzePatternQuality', () => {
    it('직원/근무종류 없으면 null', () => {
        expect(analyzePatternQuality({ id: '', teamId: 't1', type: 'common', data: ['주'] }, [], shiftTypes, settings)).toBeNull();
        expect(analyzePatternQuality({ id: '', teamId: 't1', type: 'common', data: ['주'] }, makeEmployees(1), [], settings)).toBeNull();
    });

    it('빈 패턴이면 null', () => {
        const pattern: Pattern = { id: '', teamId: 't1', type: 'common', data: [], startDate: '2017-01-01' };
        expect(analyzePatternQuality(pattern, makeEmployees(2), shiftTypes, settings)).toBeNull();
    });

    it('공통형 주주야야비비 6일 3인조 → 결과 구조 검증', () => {
        // 2인 × 3일? 여기서는 6일 패턴을 3명이 공통 순환
        const pattern: Pattern = {
            id: '', teamId: 't1', type: 'common',
            data: ['주', '주', '야', '야', '비', '비'],
            startDate: '2017-01-01',
        };
        const result = analyzePatternQuality(pattern, makeEmployees(3), shiftTypes, settings, 30);
        expect(result).not.toBeNull();
        expect(result!.perEmployee).toHaveLength(3);
        expect(result!.cycleLengthDays).toBeGreaterThan(0);
        expect(result!.score).toBeGreaterThanOrEqual(0);
        expect(result!.score).toBeLessThanOrEqual(100);
        // 각 직원 월 환산 시수는 음수가 아니어야 함
        for (const e of result!.perEmployee) {
            expect(e.monthlyS1).toBeGreaterThanOrEqual(0);
            expect(e.monthlyS3).toBeGreaterThanOrEqual(e.monthlyS1);
        }
    });

    it('전원 주간 40h → 법정 준수 뱃지, 위반 없음', () => {
        // 월~금 주간 5일 + 주말 비번, 5인이 공통 순환 (7일 패턴)
        const pattern: Pattern = {
            id: '', teamId: 't1', type: 'common',
            data: ['비', '주', '주', '주', '주', '주', '비'], // 일~토
            startDate: '2017-01-01', // 일요일
        };
        const result = analyzePatternQuality(pattern, makeEmployees(5), shiftTypes, settings, 30);
        expect(result).not.toBeNull();
        expect(result!.errorCount).toBe(0);
        expect(result!.badges).toContain('법정 준수');
    });

    it('주 40h 미만 직원에 힌트 제공', () => {
        // 주 3일 주간 = 24h < 40h
        const pattern: Pattern = {
            id: '', teamId: 't1', type: 'common',
            data: ['비', '주', '비', '주', '비', '주', '비'],
            startDate: '2017-01-01',
        };
        const result = analyzePatternQuality(pattern, makeEmployees(1), shiftTypes, settings, 30);
        expect(result).not.toBeNull();
        const emp = result!.perEmployee[0];
        expect(emp.weeklyAvgHours).toBeLessThan(40);
        expect(emp.hints.some(h => h.includes('40h 미만'))).toBe(true);
    });

    it('야간 없는 패턴 → nightGapStdev는 null', () => {
        const pattern: Pattern = {
            id: '', teamId: 't1', type: 'common',
            data: ['주', '주', '주', '주', '주', '비', '비'],
            startDate: '2017-01-01',
        };
        const result = analyzePatternQuality(pattern, makeEmployees(3), shiftTypes, settings, 30);
        expect(result!.nightGapStdev).toBeNull();
    });

    it('PREMIUM_SLACK_TARGET 상수는 10', () => {
        expect(PREMIUM_SLACK_TARGET).toBe(10);
    });
});
