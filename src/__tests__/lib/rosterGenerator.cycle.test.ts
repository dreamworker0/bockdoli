/**
 * generateCycleRosters 단위 테스트
 */
import { describe, it, expect } from 'vitest';
import { generateCycleRosters } from '../../lib/rosterGenerator';
import type { Pattern, Employee } from '../../types';

// 테스트용 직원 헬퍼
function makeEmployees(count: number): Employee[] {
    return Array.from({ length: count }, (_, i) => ({
        id: `emp-${i + 1}`,
        name: `직원${i + 1}`,
        email: `e${i + 1}@test.com`,
        teamId: 'team-1',
        active: true,
    }));
}

describe('generateCycleRosters', () => {
    it('7일 패턴 × 3명 → 21일 1주기 → 월별 분할', () => {
        const employees = makeEmployees(3);
        // 3명 × 7일 = 21개 코드 (주-주-주-주-주-비-비 패턴)
        const pattern: Pattern = {
            id: 'p1',
            teamId: 'team-1',
            type: 'common',
            data: [
                '주', '주', '주', '주', '주', '비', '비', // 직원1 주
                '비', '주', '주', '주', '주', '주', '비', // 직원2 주
                '비', '비', '주', '주', '주', '주', '주', // 직원3 주
            ],
            startDate: '2026-03-07',
        };

        const results = generateCycleRosters({
            pattern,
            employees,
            startDate: '2026-03-07',
            cycleLengthDays: 21,
            cycleCount: 1,
        });

        // 3/7 ~ 3/27 = 21일 → 3월에만 해당
        expect(results.length).toBe(1);
        expect(results[0].year).toBe(2026);
        expect(results[0].month).toBe(3);
        // 31일짜리 월, 7일~27일에 데이터, 1~6일과 28~31일은 빈 셀
        expect(results[0].employees[0].days.length).toBe(31);
        // 1일~6일까지 빈 셀
        for (let i = 0; i < 6; i++) {
            expect(results[0].employees[0].days[i].code).toBe('');
        }
        // 7일(index 6)부터 데이터 시작
        expect(results[0].employees[0].days[6].code).toBe('주');
    });

    it('42일 패턴 × 1주기 → 2개월 분할', () => {
        const employees = makeEmployees(6);
        // 6명 × 7일 = 42개 코드
        const data = Array(42).fill('주');
        const pattern: Pattern = {
            id: 'p2',
            teamId: 'team-1',
            type: 'common',
            data,
            startDate: '2026-03-07',
        };

        const results = generateCycleRosters({
            pattern,
            employees,
            startDate: '2026-03-07',
            cycleLengthDays: 42,
            cycleCount: 1,
        });

        // 3/7 ~ 4/17 = 42일 → 3월 + 4월
        expect(results.length).toBe(2);
        expect(results[0].year).toBe(2026);
        expect(results[0].month).toBe(3);
        expect(results[1].year).toBe(2026);
        expect(results[1].month).toBe(4);

        // 3월: 31일 중 7~31일 = 25일에 데이터
        expect(results[0].employees[0].days.length).toBe(31);
        // 4월: 30일 중 1~17일 = 17일에 데이터
        expect(results[1].employees[0].days.length).toBe(30);
        // 4일 18일(index 17)부터는 빈 셀
        expect(results[1].employees[0].days[17].code).toBe('');
    });

    it('42일 × 2주기 = 84일 → 3개월 분할', () => {
        const employees = makeEmployees(6);
        const data = Array(42).fill('야');
        const pattern: Pattern = {
            id: 'p3',
            teamId: 'team-1',
            type: 'common',
            data,
            startDate: '2026-03-07',
        };

        const results = generateCycleRosters({
            pattern,
            employees,
            startDate: '2026-03-07',
            cycleLengthDays: 42,
            cycleCount: 2,
        });

        // 84일: 3/7 ~ 5/29
        expect(results.length).toBe(3);
        expect(results[0].month).toBe(3);
        expect(results[1].month).toBe(4);
        expect(results[2].month).toBe(5);
    });

    it('1일부터 시작 시 월 처음부터 데이터 있음', () => {
        const employees = makeEmployees(2);
        // 2명 × 7일 = 14개 코드
        const pattern: Pattern = {
            id: 'p4',
            teamId: 'team-1',
            type: 'common',
            data: ['주', '주', '주', '주', '주', '비', '비', '비', '비', '주', '주', '주', '주', '주'],
            startDate: '2026-03-01',
        };

        const results = generateCycleRosters({
            pattern,
            employees,
            startDate: '2026-03-01',
            cycleLengthDays: 14,
            cycleCount: 1,
        });

        // 3/1 ~ 3/14 → 3월만
        expect(results.length).toBe(1);
        // 1일(index 0)부터 데이터 있음
        expect(results[0].employees[0].days[0].code).toBe('주');
    });

    it('개별형 패턴 지원', () => {
        const employees = makeEmployees(2);
        const pattern: Pattern = {
            id: 'p5',
            teamId: 'team-1',
            type: 'individual',
            data: {
                'emp-1': ['주', '주', '야', '비', '비'],
                'emp-2': ['야', '비', '비', '주', '주'],
            },
            startDate: '2026-03-01',
        };

        const results = generateCycleRosters({
            pattern,
            employees,
            startDate: '2026-03-01',
            cycleLengthDays: 5,
            cycleCount: 1,
        });

        expect(results.length).toBe(1);
        // emp-1 첫날 = '주'
        expect(results[0].employees[0].days[0].code).toBe('주');
        // emp-2 첫날 = '야'
        expect(results[0].employees[1].days[0].code).toBe('야');
    });
});
