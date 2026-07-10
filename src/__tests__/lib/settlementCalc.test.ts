import { describe, it, expect } from 'vitest';
import {
    splitIntoWeeks,
    calculateMonthlySettlement,
    buildShiftMap,
    getCodeHours,
} from '../../lib/settlementCalc';
import type { ShiftType, OrgSettings } from '../../types';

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

describe('splitIntoWeeks', () => {
    it('2026년 3월 (일요일 기산) 주차 분할', () => {
        const weeks = splitIntoWeeks(2026, 3, '일요일');
        expect(weeks.length).toBeGreaterThanOrEqual(4);
        expect(weeks[0].startDay).toBe(1);
        // 모든 날짜가 포함되어야 함
        const allDays = weeks.flatMap(w => w.dates.map(d => d.getDate()));
        expect(allDays.length).toBe(31);
    });

    it('월요일 기산 주차 분할', () => {
        const weeks = splitIntoWeeks(2026, 3, '월요일');
        expect(weeks.length).toBeGreaterThanOrEqual(4);
        // 첫째 주는 1일부터 시작
        expect(weeks[0].startDay).toBe(1);
    });
});

describe('buildShiftMap / getCodeHours', () => {
    it('근무코드 매핑', () => {
        const map = buildShiftMap(shiftTypes);
        expect(map['주'].actualWorkHours).toBe(8);
        expect(map['야'].nightHours).toBe(8);
    });

    it('비번 코드 → 0시간', () => {
        const map = buildShiftMap(shiftTypes);
        const h = getCodeHours('비', map, defaultSettings);
        expect(h.workHours).toBe(0);
        expect(h.isWorkDay).toBe(false);
    });

    it('유급휴가 코드 → 8시간', () => {
        const map = buildShiftMap(shiftTypes);
        const h = getCodeHours('휴', map, defaultSettings);
        expect(h.workHours).toBe(8);
        expect(h.isWorkDay).toBe(false);
    });
});

describe('calculateMonthlySettlement', () => {
    it('주간근무 5일/주 → 정상 (S1 ≈ 0)', () => {
        // 2026년 3월 (31일, 일~토)
        const codes: string[] = [];
        for (let d = 0; d < 31; d++) {
            const date = new Date(2026, 2, d + 1);
            const dow = date.getDay();
            // 월~금 주간, 토일 비번
            codes.push(dow >= 1 && dow <= 5 ? '주' : '비');
        }

        const result = calculateMonthlySettlement({
            codes,
            year: 2026,
            month: 3,
            shiftTypes,
            settings: defaultSettings,
            holidayDays: [],
        });

        expect(result.totalWorkDays).toBeGreaterThanOrEqual(20);
        // 주 40시간이면 연장근로 없어야 함
        expect(result.premiumPay.overtime).toBe(0);
        expect(result.premiumPay.s1).toBe(0);
    });

    it('야간근무 포함 → S1에 야간/3 반영', () => {
        // 모든 날 야간 근무 (극단적 테스트)
        const codes = Array(31).fill('야');

        const result = calculateMonthlySettlement({
            codes,
            year: 2026,
            month: 3,
            shiftTypes,
            settings: defaultSettings,
            holidayDays: [],
        });

        expect(result.totalNightHours).toBeGreaterThan(0);
        // S1 = overtime + nightHours/3. 야간 7.5h * 31일 = 232.5h, 주당으로 나누면 연장 엄청 큼
        expect(result.premiumPay.s1).toBeGreaterThan(0);
    });

    it('유연근로시간제 → 월간 합산', () => {
        const codes: string[] = [];
        for (let d = 0; d < 31; d++) {
            const date = new Date(2026, 2, d + 1);
            const dow = date.getDay();
            codes.push(dow >= 1 && dow <= 5 ? '주' : '비');
        }

        const flexSettings = { ...defaultSettings, workHoursSystem: '유연' as const };

        const result = calculateMonthlySettlement({
            codes,
            year: 2026,
            month: 3,
            shiftTypes,
            settings: flexSettings,
            holidayDays: [],
        });

        // 유연근로: 월간 합산으로 계산
        expect(result.premiumPay).toBeDefined();
    });

    it('공휴일 근로 → S2 반영', () => {
        // 3/1이 공휴일이고 주간 근무
        const codes = Array(31).fill('비');
        codes[0] = '주'; // 3/1 공휴일에 주간 근무

        const result = calculateMonthlySettlement({
            codes,
            year: 2026,
            month: 3,
            shiftTypes,
            settings: defaultSettings,
            holidayDays: [1], // 3/1 공휴일
        });

        expect(result.premiumPay.holidayUnder8).toBeGreaterThan(0);
        expect(result.premiumPay.s2).toBeGreaterThan(0);
    });
});
