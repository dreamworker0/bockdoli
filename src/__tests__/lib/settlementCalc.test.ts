import { describe, it, expect } from 'vitest';
import {
    splitIntoWeeks,
    weekdayIndexOf,
    calculateMonthlySettlement,
    buildShiftMap,
    getCodeHours,
    toSettlementOverrides,
} from '../../lib/settlementCalc';
import type { ShiftType, OrgSettings } from '../../types';

// ─── 테스트용 근무종류 ───
const shiftTypes: ShiftType[] = [
    { id: '1', code: '주', name: '주간', startTime: '09:00', endTime: '18:00', breakHours: 1, actualWorkHours: 8, nightHours: 0, group: '주간에만' },
    { id: '2', code: '야', name: '야간', startTime: '22:00', endTime: '06:00', breakHours: 0.5, actualWorkHours: 7.5, nightHours: 8, group: '야간포함' },
    { id: '3', code: '만', name: '만근', startTime: '09:00', endTime: '22:00', breakHours: 1, actualWorkHours: 12, nightHours: 0, group: '주간에만' },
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

    it('월요일 기산 주차 분할 — 매주 월요일에 새 주 시작', () => {
        const weeks = splitIntoWeeks(2026, 3, '월요일');
        expect(weeks.length).toBeGreaterThanOrEqual(4);
        // 첫째 주는 1일부터 시작
        expect(weeks[0].startDay).toBe(1);
        // 둘째 주부터는 모두 월요일에 시작해야 함 (전체 이름 '월요일' 매칭 검증)
        for (const w of weeks.slice(1)) {
            expect(w.dates[0].getDay()).toBe(1);
        }
    });

    it("'1일' 기산 — 1~7, 8~14, 15~21, 22~28, 29~말일 고정 분할", () => {
        const weeks = splitIntoWeeks(2026, 3, '1일');
        expect(weeks.map(w => w.startDay)).toEqual([1, 8, 15, 22, 29]);
        expect(weeks.map(w => w.endDay)).toEqual([7, 14, 21, 28, 31]);
        expect(weeks[4].dates.length).toBe(3);
    });
});

describe('weekdayIndexOf', () => {
    it("'일요일' → 0, '월요일' → 1, '토' → 6", () => {
        expect(weekdayIndexOf('일요일')).toBe(0);
        expect(weekdayIndexOf('월요일')).toBe(1);
        expect(weekdayIndexOf('토')).toBe(6);
    });
    it('빈 값 → -1', () => {
        expect(weekdayIndexOf(undefined)).toBe(-1);
        expect(weekdayIndexOf('')).toBe(-1);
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

    it('일 8시간 초과 기준: 12h 근무 주 3회(주 36h) → 주 연장 12h (매뉴얼 p.10)', () => {
        // 주 총 36h < 40h이지만 일별 초과 4h×3회 = 12h가 연장근로
        const codes: string[] = [];
        for (let d = 0; d < 31; d++) {
            const dow = new Date(2026, 2, d + 1).getDay();
            codes.push([1, 3, 5].includes(dow) ? '만' : '비'); // 월수금 12h
        }

        const result = calculateMonthlySettlement({
            codes,
            year: 2026,
            month: 3,
            shiftTypes,
            settings: defaultSettings,
            holidayDays: [],
        });

        const fullWeek = result.weeks.find(w => w.dates.length === 7 && w.workDays === 3);
        expect(fullWeek).toBeDefined();
        expect(fullWeek!.overtime).toBe(12);
    });

    it('휴일근로는 연장 산정에서 제외 (S2와 이중계상 금지)', () => {
        // 월~토 6일 주간(48h): 토요일이 공휴일이면 연장 0 + 휴일근로 8h
        const codes: string[] = [];
        const saturdays: number[] = [];
        for (let d = 0; d < 31; d++) {
            const dow = new Date(2026, 2, d + 1).getDay();
            codes.push(dow >= 1 && dow <= 6 ? '주' : '비');
            if (dow === 6) saturdays.push(d + 1);
        }

        const withoutHoliday = calculateMonthlySettlement({
            codes, year: 2026, month: 3, shiftTypes,
            settings: defaultSettings, holidayDays: [],
        });
        // 토요일이 휴일이 아니면 full week당 연장 8h
        expect(withoutHoliday.premiumPay.overtime).toBeGreaterThan(0);

        const withHoliday = calculateMonthlySettlement({
            codes, year: 2026, month: 3, shiftTypes,
            settings: defaultSettings, holidayDays: saturdays,
        });
        expect(withHoliday.premiumPay.overtime).toBe(0);
        expect(withHoliday.premiumPay.holidayUnder8).toBe(8 * saturdays.length);
    });

    it('유연제 법정근로시간: (40/7)×역일수 (매뉴얼 p.13)', () => {
        // 3~27일 25일 × 8h = 200h 근로, 31일 달 기준 177.14h
        const codes = Array(31).fill('비');
        for (let d = 2; d < 27; d++) codes[d] = '주';

        const flex = { ...defaultSettings, workHoursSystem: '유연' as const, legalHoursCalcMethod: '역일수' };
        const result = calculateMonthlySettlement({
            codes, year: 2026, month: 3, shiftTypes,
            settings: flex, holidayDays: [],
        });
        expect(result.premiumPay.overtime).toBeCloseTo(200 - (40 / 7) * 31, 2);
    });

    it("유연제 '역일수-휴일수' 방식: 휴일수만큼 기준 차감", () => {
        const codes = Array(31).fill('비');
        for (let d = 2; d < 27; d++) codes[d] = '주';

        const flex = { ...defaultSettings, workHoursSystem: '유연' as const, legalHoursCalcMethod: '역일수-휴일수' };
        const result = calculateMonthlySettlement({
            codes, year: 2026, month: 3, shiftTypes,
            settings: flex, holidayDays: [1, 2], // 휴일 2일 (비번인 날)
        });
        expect(result.premiumPay.overtime).toBeCloseTo(200 - (40 / 7) * 29, 2);
    });

    it('주휴일 요일의 휴일근로는 상근직 전용 (매뉴얼 p.17)', () => {
        // 일요일마다 근무
        const codes: string[] = [];
        let sundayCount = 0;
        for (let d = 0; d < 31; d++) {
            const dow = new Date(2026, 2, d + 1).getDay();
            codes.push(dow === 0 ? '주' : '비');
            if (dow === 0) sundayCount++;
        }

        // 상근직: 일요일 근무 = 휴일근로
        const regular = calculateMonthlySettlement({
            codes, year: 2026, month: 3, shiftTypes,
            settings: { ...defaultSettings, jobType: '상근직', weeklyHoliday: '일요일' },
            holidayDays: [],
        });
        expect(regular.premiumPay.holidayUnder8).toBe(8 * sundayCount);

        // 교대직: 비번일이 주휴일이므로 일요일 근무는 휴일근로 아님
        const shift = calculateMonthlySettlement({
            codes, year: 2026, month: 3, shiftTypes,
            settings: { ...defaultSettings, jobType: '교대직' },
            holidayDays: [],
        });
        expect(shift.premiumPay.holidayUnder8).toBe(0);
    });

    it("휴일에 유급휴가('휴') → 휴일근로 아님", () => {
        const codes = Array(31).fill('비');
        codes[0] = '휴'; // 3/1 공휴일에 유급휴가

        const result = calculateMonthlySettlement({
            codes, year: 2026, month: 3, shiftTypes,
            settings: defaultSettings, holidayDays: [1],
        });
        expect(result.premiumPay.holidayUnder8).toBe(0);
        expect(result.premiumPay.s2).toBe(0);
    });
});

describe('toSettlementOverrides', () => {
    it('actualWorkHours → workHours 필드 변환', () => {
        const converted = toSettlementOverrides({
            4: { actualWorkHours: 10, nightHours: 2, memo: '연장' },
        });
        expect(converted).toEqual({ 4: { workHours: 10, nightHours: 2 } });
    });
    it('빈 입력 → undefined', () => {
        expect(toSettlementOverrides(undefined)).toBeUndefined();
        expect(toSettlementOverrides({})).toBeUndefined();
    });
});
