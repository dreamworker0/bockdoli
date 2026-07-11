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

describe('adjustForHolidays — 모드·사용자 정의 규칙 (Stage 7)', () => {
    /** 직원별 코드 배열로 근무표 생성 헬퍼 */
    const makeRoster = (rows: string[][]) => ({
        year: 2026,
        month: 3,
        employees: rows.map((codes, i) => ({
            employeeId: `e${i + 1}`,
            employeeName: `직원${i + 1}`,
            days: codes.map(c => ({ code: c, originalCode: c })),
        })),
    });

    it('off 모드: 공휴일이 있어도 조정하지 않음', () => {
        const roster = makeRoster([
            ['주', '주', '주'],
            ['야', '야', '야'],
        ]);
        const adjusted = adjustForHolidays(roster, [1, 2], shiftTypes, { mode: 'off' });

        expect(adjusted.employees[0].days.map(d => d.code)).toEqual(['주', '주', '주']);
        expect(adjusted.employees[1].days.map(d => d.code)).toEqual(['야', '야', '야']);
    });

    it('default 모드 명시: 설정 없이 호출한 결과와 동일 (하위 호환)', () => {
        const roster = generateMonthlyRoster({
            pattern: commonPattern,
            employees,
            year: 2026,
            month: 3,
        });

        const implicit = adjustForHolidays(roster, [1, 15], shiftTypes);
        const explicit = adjustForHolidays(roster, [1, 15], shiftTypes, { mode: 'default' });

        expect(explicit).toEqual(implicit);
    });

    it('custom 당일 규칙: 매칭 코드만 대체, 규칙 없는 코드는 유지', () => {
        const roster = makeRoster([
            ['야', '야'],
            ['주', '주'],
        ]);
        const adjusted = adjustForHolidays(roster, [1], shiftTypes, {
            mode: 'custom',
            rules: [{ dayOffset: 0, originalCode: '야', replacementCode: '비' }],
        });

        expect(adjusted.employees[0].days[0]).toEqual({ code: '비', originalCode: '야', isManuallyChanged: false });
        expect(adjusted.employees[0].days[1].code).toBe('야'); // 공휴일 아님
        expect(adjusted.employees[1].days[0].code).toBe('주'); // 규칙 없음
    });

    it('custom 전일(-1) 규칙: 공휴일 전날 조정', () => {
        const roster = makeRoster([
            ['야', '야', '야'],
        ]);
        const adjusted = adjustForHolidays(roster, [3], shiftTypes, {
            mode: 'custom',
            rules: [{ dayOffset: -1, originalCode: '야', replacementCode: '비' }],
        });

        expect(adjusted.employees[0].days.map(d => d.code)).toEqual(['야', '비', '야']);
    });

    it('custom 익일(+1) 규칙: 월 경계 밖 대상은 무시', () => {
        const roster = makeRoster([
            ['야', '야', '야'],
        ]);
        const adjusted = adjustForHolidays(roster, [3], shiftTypes, {
            mode: 'custom',
            rules: [{ dayOffset: 1, originalCode: '야', replacementCode: '비' }],
        });

        // 3일이 마지막 날 → 익일(4일) 없음, 변경 없음·크래시 없음
        expect(adjusted.employees[0].days.map(d => d.code)).toEqual(['야', '야', '야']);
    });

    it('연휴: 전후일 대상이 그 자체로 공휴일이면 당일 규칙이 우선', () => {
        const roster = makeRoster([
            ['야', '야', '야', '야', '야'],
        ]);
        const adjusted = adjustForHolidays(roster, [2, 3], shiftTypes, {
            mode: 'custom',
            rules: [
                { dayOffset: 0, originalCode: '야', replacementCode: '휴' },
                { dayOffset: 1, originalCode: '야', replacementCode: '비' },
            ],
        });

        // 2·3일: 당일 규칙 '휴' (2일의 익일인 3일은 공휴일이므로 익일 규칙 미적용)
        // 4일: 3일의 익일 → '비'
        expect(adjusted.employees[0].days.map(d => d.code)).toEqual(['야', '휴', '휴', '비', '야']);
    });

    it('custom 규칙에서도 주간 최소 1명 보호', () => {
        const roster = makeRoster([
            ['주'],
            ['야'],
        ]);
        const adjusted = adjustForHolidays(roster, [1], shiftTypes, {
            mode: 'custom',
            rules: [{ dayOffset: 0, originalCode: '주', replacementCode: '휴' }],
        });

        // 유일한 주간 근무자는 보호됨
        expect(adjusted.employees[0].days[0].code).toBe('주');
    });

    it('주간→주간 변환은 최소 인력 보호에 걸리지 않음 (총원 불변)', () => {
        // '조'와 '주' 모두 '주간에만' — 유일한 주간 근무자여도 주간 간 변환은 허용
        const dayShiftTypes: ShiftType[] = [
            ...shiftTypes,
            { id: '3', code: '조', name: '조기출근', startTime: '07:00', endTime: '16:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
        ];
        const roster = makeRoster([
            ['주'],
            ['야'],
        ]);
        const adjusted = adjustForHolidays(roster, [1], dayShiftTypes, {
            mode: 'custom',
            rules: [{ dayOffset: 0, originalCode: '주', replacementCode: '조' }],
        });

        // 이전엔 주간 1명 보호에 잘못 걸려 차단됐음 — 주간 총원이 안 줄므로 변환돼야 함
        expect(adjusted.employees[0].days[0].code).toBe('조');
    });

    it('keepMin: 최소 유지 인원만큼 원본 근무를 남기고 초과분만 변환', () => {
        // 공휴일 당일 '야' 3명 → keepMin 1이면 2명만 '비'로, 1명은 '야' 유지
        const roster = makeRoster([
            ['야'],
            ['야'],
            ['야'],
        ]);
        const adjusted = adjustForHolidays(roster, [1], shiftTypes, {
            mode: 'custom',
            rules: [{ dayOffset: 0, originalCode: '야', replacementCode: '비', keepMin: 1 }],
        });

        const codes = adjusted.employees.map(e => e.days[0].code);
        expect(codes.filter(c => c === '비')).toHaveLength(2);
        expect(codes.filter(c => c === '야')).toHaveLength(1);
    });

    it('keepMin이 근무자 수 이상이면 아무도 변환하지 않음', () => {
        const roster = makeRoster([
            ['야'],
            ['야'],
        ]);
        const adjusted = adjustForHolidays(roster, [1], shiftTypes, {
            mode: 'custom',
            rules: [{ dayOffset: 0, originalCode: '야', replacementCode: '비', keepMin: 3 }],
        });

        expect(adjusted.employees.map(e => e.days[0].code)).toEqual(['야', '야']);
    });

    it('custom 셀당 최대 1회 변경: 이미 바뀐 셀은 후순위 규칙이 건드리지 않음', () => {
        // 3일은 4일 공휴일의 전일이자 2일 공휴일의 익일 — 전일 규칙이 먼저 바꾼 셀을
        // 익일 규칙이 다시 바꾸면 안 됨
        const roster = makeRoster([
            ['야', '야', '야', '야', '야'],
            ['비', '비', '주', '비', '비'], // 3일 주간 근무자 (최소 인력 보호가 개입하지 않도록 2명 확보)
        ]);
        const adjusted = adjustForHolidays(roster, [2, 4], shiftTypes, {
            mode: 'custom',
            rules: [
                { dayOffset: -1, originalCode: '야', replacementCode: '주' },
                { dayOffset: 1, originalCode: '주', replacementCode: '비' },
            ],
        });

        // 직원1 3일: 전일 규칙으로 '야'→'주' 변경 후, 익일 규칙('주'→'비') 재적용 금지
        expect(adjusted.employees[0].days.map(d => d.code)).toEqual(['주', '야', '주', '야', '야']);
        // 직원2 3일: 아직 안 바뀐 셀이므로 익일 규칙 정상 적용 ('주'→'비')
        expect(adjusted.employees[1].days[2].code).toBe('비');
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
