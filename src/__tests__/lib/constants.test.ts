import { describe, it, expect } from 'vitest';
import {
    LEGAL_BREAK_THRESHOLDS,
    NIGHT_START_HOUR,
    NIGHT_END_HOUR,
    NIGHT_END_HOUR_CONTINUOUS,
    WEEKLY_STANDARD_HOURS,
    WEEKLY_MAX_HOURS,
    WEEKLY_MAX_OVERTIME,
    DAILY_MAX_HOURS,
    CODE_OFF,
    CODE_PAID_LEAVE,
    PAID_LEAVE_HOURS,
    DEFAULT_WEEK_START,
    WEEK_DAYS,
    JOB_TYPE_OPTIONS,
    DEFAULT_SHIFT_TYPES_BY_JOB,
    MAX_TEAM_SIZE,
    AUTO_GENERATE_MONTHS,
    VALIDATION_LEVEL,
} from '../../lib/constants';

describe('LEGAL_BREAK_THRESHOLDS', () => {
    it('내림차순 정렬 (minHours 기준)', () => {
        for (let i = 1; i < LEGAL_BREAK_THRESHOLDS.length; i++) {
            expect(LEGAL_BREAK_THRESHOLDS[i - 1].minHours).toBeGreaterThan(
                LEGAL_BREAK_THRESHOLDS[i].minHours,
            );
        }
    });

    it('breakHours도 내림차순', () => {
        for (let i = 1; i < LEGAL_BREAK_THRESHOLDS.length; i++) {
            expect(LEGAL_BREAK_THRESHOLDS[i - 1].breakHours).toBeGreaterThan(
                LEGAL_BREAK_THRESHOLDS[i].breakHours,
            );
        }
    });

    it('4.5h 이상일 때 최소 0.5h 휴게', () => {
        const last = LEGAL_BREAK_THRESHOLDS[LEGAL_BREAK_THRESHOLDS.length - 1];
        expect(last.minHours).toBe(4.5);
        expect(last.breakHours).toBe(0.5);
    });
});

describe('야간 근로 상수', () => {
    it('22시~06시 야간시간대', () => {
        expect(NIGHT_START_HOUR).toBe(22);
        expect(NIGHT_END_HOUR).toBe(6);
    });

    it('연속 기준 야간 종료는 30 (24+6)', () => {
        expect(NIGHT_END_HOUR_CONTINUOUS).toBe(30);
        expect(NIGHT_END_HOUR_CONTINUOUS).toBe(24 + NIGHT_END_HOUR);
    });
});

describe('근로시간 법정 한도', () => {
    it('주당 기본 40h', () => {
        expect(WEEKLY_STANDARD_HOURS).toBe(40);
    });

    it('주당 최대 52h (40 + 12)', () => {
        expect(WEEKLY_MAX_HOURS).toBe(52);
        expect(WEEKLY_MAX_HOURS).toBe(WEEKLY_STANDARD_HOURS + WEEKLY_MAX_OVERTIME);
    });

    it('주당 최대 연장 12h', () => {
        expect(WEEKLY_MAX_OVERTIME).toBe(12);
    });

    it('일 최대 12h', () => {
        expect(DAILY_MAX_HOURS).toBe(12);
    });
});

describe('특수 근무 코드', () => {
    it('비번 코드는 "비"', () => {
        expect(CODE_OFF).toBe('비');
    });

    it('유급휴가 코드는 "휴", 인정 시간 8h', () => {
        expect(CODE_PAID_LEAVE).toBe('휴');
        expect(PAID_LEAVE_HOURS).toBe(8);
    });
});

describe('DEFAULT_SHIFT_TYPES_BY_JOB', () => {
    it('모든 직군 옵션에 프리셋 존재', () => {
        for (const job of JOB_TYPE_OPTIONS) {
            expect(DEFAULT_SHIFT_TYPES_BY_JOB[job]).toBeDefined();
            expect(DEFAULT_SHIFT_TYPES_BY_JOB[job].length).toBeGreaterThan(0);
        }
    });

    it('각 프리셋의 필수 필드 존재', () => {
        for (const [, shifts] of Object.entries(DEFAULT_SHIFT_TYPES_BY_JOB)) {
            for (const s of shifts) {
                expect(s.code).toBeTruthy();
                expect(s.name).toBeTruthy();
                expect(s.startTime).toMatch(/^\d{2}:\d{2}$/);
                expect(s.endTime).toMatch(/^\d{2}:\d{2}$/);
                expect(typeof s.breakHours).toBe('number');
                expect(typeof s.nightHours).toBe('number');
            }
        }
    });

    it('생활지원에 주/야/만 포함', () => {
        const codes = DEFAULT_SHIFT_TYPES_BY_JOB['생활지원'].map(s => s.code);
        expect(codes).toContain('주');
        expect(codes).toContain('야');
        expect(codes).toContain('만');
    });
});

describe('기타 상수', () => {
    it('WEEK_DAYS는 일~토 7요일', () => {
        expect(WEEK_DAYS).toHaveLength(7);
        expect(WEEK_DAYS[0]).toBe('일');
        expect(WEEK_DAYS[6]).toBe('토');
    });

    it('DEFAULT_WEEK_START는 일요일', () => {
        expect(DEFAULT_WEEK_START).toBe('일요일');
    });

    it('MAX_TEAM_SIZE = 15', () => {
        expect(MAX_TEAM_SIZE).toBe(15);
    });

    it('AUTO_GENERATE_MONTHS = 3', () => {
        expect(AUTO_GENERATE_MONTHS).toBe(3);
    });

    it('VALIDATION_LEVEL 3단계', () => {
        expect(VALIDATION_LEVEL.ERROR).toBe('error');
        expect(VALIDATION_LEVEL.WARNING).toBe('warning');
        expect(VALIDATION_LEVEL.INFO).toBe('info');
    });
});
