import { describe, it, expect } from 'vitest';
import {
    gcd,
    lcm,
    lcmArray,
    analyzePatternCycle,
} from '../../lib/patternCycleAnalysis';
import type { Pattern, Employee, ShiftType } from '../../types';

// ── 테스트 픽스처 ──

const shiftTypes: ShiftType[] = [
    { id: '1', code: '조', name: '주간 조', startTime: '07:00', endTime: '16:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
    { id: '2', code: '반', name: '주간 반', startTime: '12:00', endTime: '21:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
    { id: '3', code: '야', name: '야간', startTime: '21:00', endTime: '07:00', breakHours: 1, actualWorkHours: 8, nightHours: 6, group: '야간포함' },
    { id: '4', code: '비', name: '비번', startTime: '00:00', endTime: '00:00', breakHours: 0, actualWorkHours: 0, nightHours: 0, group: '주간에만' },
];

function makeEmployees(count: number): Employee[] {
    return Array.from({ length: count }, (_, i) => ({
        id: `e${i + 1}`,
        name: `직원${i + 1}`,
        email: `e${i + 1}@test.com`,
        teamId: 't1',
        active: true,
    }));
}

// ═══════════════════════════════════════════
//  GCD / LCM 기본 연산
// ═══════════════════════════════════════════

describe('gcd', () => {
    it('기본 케이스', () => {
        expect(gcd(12, 8)).toBe(4);
        expect(gcd(7, 5)).toBe(1);
        expect(gcd(15, 5)).toBe(5);
    });

    it('같은 수', () => {
        expect(gcd(7, 7)).toBe(7);
    });

    it('0 포함', () => {
        expect(gcd(0, 5)).toBe(5);
        expect(gcd(5, 0)).toBe(5);
    });
});

describe('lcm', () => {
    it('기본 케이스', () => {
        expect(lcm(4, 6)).toBe(12);
        expect(lcm(7, 5)).toBe(35);
        expect(lcm(3, 7)).toBe(21);
    });

    it('같은 수', () => {
        expect(lcm(7, 7)).toBe(7);
    });

    it('배수 관계', () => {
        expect(lcm(3, 9)).toBe(9);
    });

    it('0 포함', () => {
        expect(lcm(0, 5)).toBe(0);
    });
});

describe('lcmArray', () => {
    it('여러 수의 LCM', () => {
        expect(lcmArray([3, 5, 7])).toBe(105);
        expect(lcmArray([4, 6, 8])).toBe(24);
    });

    it('빈 배열', () => {
        expect(lcmArray([])).toBe(0);
    });

    it('단일 원소', () => {
        expect(lcmArray([7])).toBe(7);
    });
});

// ═══════════════════════════════════════════
//  패턴 주기 분석
// ═══════════════════════════════════════════

describe('analyzePatternCycle', () => {
    it('공통형 7일 패턴 × 7명 → 주기 49일, 주 40h 균질', () => {
        // 패턴: 야 비 비 조 조 반 반 (7명 × 7일 = 49개 코드)
        const unitPattern = ['야', '비', '비', '조', '조', '반', '반'];
        // 각 직원의 패턴 행을 1일씩 밀려서 구성 (MOD 시프트 시뮬레이션)
        const data: string[] = [];
        for (let i = 0; i < 7; i++) {
            for (let d = 0; d < 7; d++) {
                data.push(unitPattern[(d + i) % 7]);
            }
        }

        const pattern: Pattern = { id: 'p1', teamId: 't1', type: 'common', data };
        const employees = makeEmployees(7);

        const result = analyzePatternCycle(pattern, employees, shiftTypes);

        expect(result).not.toBeNull();
        // MOD 시프트: 7일마다 행 이동 × 7개 행 = 49일 완전 주기
        expect(result!.cycleLengthDays).toBe(49);
        expect(result!.isUniform).toBe(true);
        expect(result!.weeklyAvgHours).toBe(40);
    });

    it('공통형 5일 패턴 × 7명 → 주기 35일', () => {
        // 5일 패턴: 조 반 야 비 비 (7명 × 5일 = 35개 코드)
        const unitPattern = ['조', '반', '야', '비', '비'];
        const data: string[] = [];
        for (let i = 0; i < 7; i++) {
            for (let d = 0; d < 5; d++) {
                data.push(unitPattern[(d + i) % 5]);
            }
        }

        const pattern: Pattern = { id: 'p2', teamId: 't1', type: 'common', data };
        const employees = makeEmployees(7);

        const result = analyzePatternCycle(pattern, employees, shiftTypes);

        expect(result).not.toBeNull();
        expect(result!.patternUnitDays).toBe(5);
        expect(result!.cycleLengthDays).toBe(35);
        expect(result!.isUniform).toBe(true);
    });

    it('공통형 3인 4일 패턴 → 주기 12일', () => {
        // 4일 패턴: 조 야 비 비 (3명 × 4일 = 12개 코드)
        const unitPattern = ['조', '야', '비', '비'];
        const data: string[] = [];
        for (let i = 0; i < 3; i++) {
            for (let d = 0; d < 4; d++) {
                data.push(unitPattern[(d + i) % 4]);
            }
        }

        const pattern: Pattern = { id: 'p3', teamId: 't1', type: 'common', data };
        const employees = makeEmployees(3);

        const result = analyzePatternCycle(pattern, employees, shiftTypes);

        expect(result).not.toBeNull();
        expect(result!.cycleLengthDays).toBe(12);
    });

    it('개별형 패턴 — 불균질 판별', () => {
        const pattern: Pattern = {
            id: 'p4',
            teamId: 't1',
            type: 'individual',
            data: {
                'e1': ['조', '조', '비'],       // 3일 주기, 주 2/3 근무
                'e2': ['야', '야', '야', '비'], // 4일 주기, 주 3/4 근무
            },
        };
        const employees = makeEmployees(2);

        const result = analyzePatternCycle(pattern, employees, shiftTypes);

        expect(result).not.toBeNull();
        // LCM(3, 4) = 12일
        expect(result!.cycleLengthDays).toBe(12);
        // 주당 평균이 다르므로 불균질
        expect(result!.isUniform).toBe(false);
    });

    it('직원 0명이면 null 반환', () => {
        const pattern: Pattern = { id: 'p5', teamId: 't1', type: 'common', data: ['조', '비'] };
        const result = analyzePatternCycle(pattern, [], shiftTypes);
        expect(result).toBeNull();
    });

    it('빈 패턴이면 null 반환', () => {
        const pattern: Pattern = { id: 'p6', teamId: 't1', type: 'common', data: [] };
        const result = analyzePatternCycle(pattern, makeEmployees(3), shiftTypes);
        expect(result).toBeNull();
    });

    it('주당 평균 시간 계산 정확도', () => {
        // 7일 패턴 1명: 조 조 반 반 야 비 비 = 5 * 8 = 40h / 1주 = 40h
        const pattern: Pattern = {
            id: 'p7',
            teamId: 't1',
            type: 'common',
            data: ['조', '조', '반', '반', '야', '비', '비'],
        };
        const employees = makeEmployees(1);

        const result = analyzePatternCycle(pattern, employees, shiftTypes);

        expect(result).not.toBeNull();
        expect(result!.perEmployee[0].totalHours).toBe(40);
        expect(result!.perEmployee[0].weeklyAvgHours).toBe(40);
        expect(result!.perEmployee[0].totalNightHours).toBe(6); // 야간 1회 × 6h
    });
});
