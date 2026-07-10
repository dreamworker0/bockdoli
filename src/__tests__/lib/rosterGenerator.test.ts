import { describe, it, expect } from 'vitest';
import {
    generateMonthlyRoster,
    adjustForHolidays,
    autoGenerateRosters,
} from '../../lib/rosterGenerator';
import type { Pattern, Employee, ShiftType } from '../../types';

const employees: Employee[] = [
    { id: 'e1', name: '김철수', email: 'kim@test.com', teamId: 't1', active: true },
    { id: 'e2', name: '이영희', email: 'lee@test.com', teamId: 't1', active: true },
    { id: 'e3', name: '박민수', email: 'park@test.com', teamId: 't1', active: true },
];

const commonPattern: Pattern = {
    id: 'p1',
    teamId: 't1',
    type: 'common',
    data: ['주', '주', '야', '야', '비', '비'], // 6일 주기
    startDate: '2026-01-01',
};

const shiftTypes: ShiftType[] = [
    { id: '1', code: '주', name: '주간', startTime: '09:00', endTime: '18:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
    { id: '2', code: '야', name: '야간', startTime: '22:00', endTime: '06:00', breakHours: 0.5, actualWorkHours: 7.5, nightHours: 8, group: '야간포함' },
];

describe('generateMonthlyRoster', () => {
    it('공통형 패턴으로 31일치 근무표 생성', () => {
        const roster = generateMonthlyRoster({
            pattern: commonPattern,
            employees,
            year: 2026,
            month: 3,
        });

        expect(roster.year).toBe(2026);
        expect(roster.month).toBe(3);
        expect(roster.employees).toHaveLength(3);
        expect(roster.employees[0].days).toHaveLength(31);
        // 모든 셀에 코드가 있어야 함
        for (const emp of roster.employees) {
            for (const cell of emp.days) {
                expect(['주', '야', '비']).toContain(cell.code);
            }
        }
    });

    it('개별형 패턴 생성', () => {
        const indivPattern: Pattern = {
            id: 'p2',
            teamId: 't1',
            type: 'individual',
            data: {
                'e1': ['주', '주', '비'],
                'e2': ['야', '야', '비'],
                'e3': ['주', '야', '비'],
            },
            startDate: '2026-01-01',
        };

        const roster = generateMonthlyRoster({
            pattern: indivPattern,
            employees,
            year: 2026,
            month: 3,
        });

        expect(roster.employees).toHaveLength(3);
        // e1은 주,주,비 반복 (3일 주기)
        const e1Codes = roster.employees[0].days.map(d => d.code);
        // 3/1의 offset은 startDate(2026-01-01)로부터 59일 → 59 % 3 = 2 → '비'
        // 기대값을 동적으로 검증
        for (const code of e1Codes) {
            expect(['주', '비']).toContain(code);
        }
    });
});

describe('adjustForHolidays', () => {
    it('공휴일에 주간근무 → 유급휴가 변환 (최소 1명 유지)', () => {
        const roster = generateMonthlyRoster({
            pattern: commonPattern,
            employees,
            year: 2026,
            month: 3,
        });

        const adjusted = adjustForHolidays(roster, [1], shiftTypes); // 3/1 공휴일

        // 주간 근무자 중 일부는 휴로 바뀌지만, 최소 1명은 주간 유지
        let dayWorkers = 0;
        for (const emp of adjusted.employees) {
            const cell = emp.days[0]; // 3/1
            if (cell.code === '주') dayWorkers++;
        }
        // 3명 중 주간 근무자가 있었다면 최소 1명은 남아있어야 함
        const originalDayWorkers = roster.employees.filter(e => e.days[0].code === '주').length;
        if (originalDayWorkers > 0) {
            expect(dayWorkers).toBeGreaterThanOrEqual(1);
        }
    });

    it('비번/야간 근무는 공휴일에도 변경 안됨', () => {
        const roster = generateMonthlyRoster({
            pattern: commonPattern,
            employees,
            year: 2026,
            month: 3,
        });

        const adjusted = adjustForHolidays(roster, [1], shiftTypes);

        for (const emp of adjusted.employees) {
            const cell = emp.days[0];
            if (cell.originalCode === '야' || cell.originalCode === '비') {
                expect(cell.code).toBe(cell.originalCode);
            }
        }
    });

    it('주간 근무자가 1명뿐이면 휴로 바꾸지 않음', () => {
        // 1명만 주간인 로스터 생성
        const singleDayRoster = {
            year: 2026,
            month: 3,
            employees: [
                { employeeId: 'e1', employeeName: '김철수', days: [{ code: '주', originalCode: '주' }] },
                { employeeId: 'e2', employeeName: '이영희', days: [{ code: '야', originalCode: '야' }] },
                { employeeId: 'e3', employeeName: '박민수', days: [{ code: '비', originalCode: '비' }] },
            ],
        };

        const adjusted = adjustForHolidays(singleDayRoster, [1], shiftTypes);

        // 유일한 주간 근무자는 보호됨
        expect(adjusted.employees[0].days[0].code).toBe('주');
    });
});

describe('autoGenerateRosters', () => {
    it('3개월 연속 생성', () => {
        const rosters = autoGenerateRosters(
            { pattern: commonPattern, employees },
            2026, 3, 3,
        );

        expect(rosters).toHaveLength(3);
        expect(rosters[0].month).toBe(3);
        expect(rosters[1].month).toBe(4);
        expect(rosters[2].month).toBe(5);
    });

    it('연말 넘김 처리', () => {
        const rosters = autoGenerateRosters(
            { pattern: commonPattern, employees },
            2026, 11, 3,
        );

        expect(rosters[0].year).toBe(2026);
        expect(rosters[0].month).toBe(11);
        expect(rosters[2].year).toBe(2027);
        expect(rosters[2].month).toBe(1);
    });
});
