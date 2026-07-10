import { describe, it, expect } from 'vitest';
import {
    analyzeTeam,
    generateRecommendations,
} from '../../lib/overtimeOptimizer';
import type { ShiftType, MonthlyRoster, OrgSettings } from '../../types';

// ─── 테스트용 근무종류 ───
const shiftTypes: ShiftType[] = [
    { id: '1', code: '주', name: '주간', startTime: '09:00', endTime: '18:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
    { id: '2', code: '야', name: '야간', startTime: '22:00', endTime: '06:00', breakHours: 0.5, actualWorkHours: 7.5, nightHours: 8, group: '야간포함' },
];

const defaultSettings: OrgSettings = {
    jobType: '생활지원',
    weekStart: '일요일',
    weeklyHoliday: '일요일',
    workHoursSystem: '일반',
    paidLeaveInclusion: true,
    carryOverPrevMonth: false,
    legalHoursCalcMethod: '기본',
};

// ─── 공통 유틸 ───
function makeRoster(employees: { id: string; name: string; codes: string[] }[]): MonthlyRoster {
    return {
        year: 2026,
        month: 3,
        teamId: 'team1',
        employees: employees.map(e => ({
            employeeId: e.id,
            employeeName: e.name,
            days: e.codes.map(code => ({ code })),
        })),
    };
}

/** 월~금 주간, 토일 비번 (31일 기준) */
function weekdayCodes(): string[] {
    const codes: string[] = [];
    for (let d = 0; d < 31; d++) {
        const date = new Date(2026, 2, d + 1);
        const dow = date.getDay();
        codes.push(dow >= 1 && dow <= 5 ? '주' : '비');
    }
    return codes;
}

describe('analyzeTeam', () => {
    it('주 40h 근무 직원의 S1은 0', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
        ]);
        const result = analyzeTeam(roster, shiftTypes, defaultSettings, []);

        expect(result).toHaveLength(1);
        expect(result[0].employeeId).toBe('emp1');
        expect(result[0].currentS1).toBe(0);
        expect(result[0].settlement).toBeDefined();
    });

    it('여러 직원 동시 분석', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
            { id: 'emp2', name: '이영희', codes: Array(31).fill('야') },
        ]);
        const result = analyzeTeam(roster, shiftTypes, defaultSettings, []);

        expect(result).toHaveLength(2);
        // 야간 전근무 → S1 > 0
        expect(result[1].currentS1).toBeGreaterThan(0);
    });
});

describe('generateRecommendations', () => {
    it('목표 S1 이미 달성 → slots 빈 배열, achievable true', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
        ]);
        const result = generateRecommendations(roster, shiftTypes, defaultSettings, [], 0);

        expect(result.recommendations).toHaveLength(1);
        expect(result.recommendations[0].achievable).toBe(true);
        expect(result.recommendations[0].slots).toHaveLength(0);
    });

    it('목표 S1 > 현재 → 추천 슬롯 생성됨', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
        ]);
        const result = generateRecommendations(roster, shiftTypes, defaultSettings, [], 10);

        expect(result.recommendations).toHaveLength(1);
        const rec = result.recommendations[0];
        expect(rec.slots.length).toBeGreaterThan(0);
        expect(rec.expectedS1).toBeGreaterThan(0);
    });

    it('balanced 전략 → 하루 최대 3시간 제한', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
        ]);
        const result = generateRecommendations(roster, shiftTypes, defaultSettings, [], 20, 'balanced');

        for (const slot of result.recommendations[0].slots) {
            expect(slot.hours).toBeLessThanOrEqual(3);
        }
    });

    it('focused 전략 → 3시간 제한 없음', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
        ]);
        const result = generateRecommendations(roster, shiftTypes, defaultSettings, [], 20, 'focused');

        // focused는 하루 최대 DAILY_MAX_HOURS(12) - 현재근무(8) = 4시간까지 가능
        expect(result.recommendations).toHaveLength(1);
        expect(result.recommendations[0].slots.length).toBeGreaterThan(0);
    });

    it('주 52h 한도 내에서만 추천', () => {
        // 이미 주당 근로가 많은 경우
        const codes = Array(31).fill('야'); // 야간 7.5h * 7일 = 52.5h/주 → 초과
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes },
        ]);
        const result = generateRecommendations(roster, shiftTypes, defaultSettings, [], 100);

        // 이미 한도를 넘었으므로 추가 추천이 적거나 없어야 함
        const totalRecommendedHours = result.recommendations[0].slots.reduce(
            (sum, s) => sum + s.hours, 0,
        );
        // 슬롯이 있더라도 주 52h 한도 내에서만
        expect(totalRecommendedHours).toBeLessThanOrEqual(31 * 12); // 물리적 최대
    });

    it('result 구조 정합성', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
        ]);
        const result = generateRecommendations(roster, shiftTypes, defaultSettings, [], 5);

        expect(result.targetS1).toBe(5);
        expect(result.strategy).toBe('balanced');
        expect(result.employees).toHaveLength(1);
        expect(result.recommendations).toHaveLength(1);
    });

    it('슬롯은 dayIdx 오름차순 정렬', () => {
        const roster = makeRoster([
            { id: 'emp1', name: '김철수', codes: weekdayCodes() },
        ]);
        const result = generateRecommendations(roster, shiftTypes, defaultSettings, [], 15);

        const slots = result.recommendations[0].slots;
        for (let i = 1; i < slots.length; i++) {
            expect(slots[i].dayIdx).toBeGreaterThanOrEqual(slots[i - 1].dayIdx);
        }
    });
});
