import { describe, it, expect } from 'vitest';
import {
    calcLegalBreak,
    calcNightHoursExact,
    calcActualWorkHours,
    calcTotalSpan,
    calcShiftTypeFields,
    parseTime,
} from '../../lib/calculations';

describe('parseTime', () => {
    it('09:00 → 9', () => expect(parseTime('09:00')).toBe(9));
    it('09:30 → 9.5', () => expect(parseTime('09:30')).toBe(9.5));
    it('00:00 → 0', () => expect(parseTime('00:00')).toBe(0));
    it('23:45 → 23.75', () => expect(parseTime('23:45')).toBe(23.75));
});

describe('calcTotalSpan', () => {
    it('09:00~18:00 = 9h', () => expect(calcTotalSpan('09:00', '18:00')).toBe(9));
    it('22:00~06:00 = 8h (익일)', () => expect(calcTotalSpan('22:00', '06:00')).toBe(8));
    it('15:00~23:00 = 8h', () => expect(calcTotalSpan('15:00', '23:00')).toBe(8));
});

describe('calcLegalBreak', () => {
    it('4h → 0 (미만)', () => expect(calcLegalBreak(4)).toBe(0));
    it('4.5h → 0.5', () => expect(calcLegalBreak(4.5)).toBe(0.5));
    it('8h → 0.5 (4.5~9 구간)', () => expect(calcLegalBreak(8)).toBe(0.5));
    it('9h → 1', () => expect(calcLegalBreak(9)).toBe(1));
    it('12h → 1 (9~13.5 구간)', () => expect(calcLegalBreak(12)).toBe(1));
    it('13.5h → 1.5', () => expect(calcLegalBreak(13.5)).toBe(1.5));
    it('18h → 2', () => expect(calcLegalBreak(18)).toBe(2));
    it('22.5h → 2.5', () => expect(calcLegalBreak(22.5)).toBe(2.5));
    it('24h → 2.5', () => expect(calcLegalBreak(24)).toBe(2.5));
});

describe('calcNightHoursExact', () => {
    it('09:00~18:00 = 0h (주간)', () => {
        expect(calcNightHoursExact('09:00', '18:00')).toBe(0);
    });
    it('22:00~06:00 = 8h (전체 야간)', () => {
        expect(calcNightHoursExact('22:00', '06:00')).toBe(8);
    });
    it('20:00~06:00 = 8h (20시~22시는 야간 아님)', () => {
        expect(calcNightHoursExact('20:00', '06:00')).toBe(8);
    });
    it('18:00~02:00 = 4h (22~02)', () => {
        expect(calcNightHoursExact('18:00', '02:00')).toBe(4);
    });
    it('23:00~07:00 = 7h (23~06)', () => {
        expect(calcNightHoursExact('23:00', '07:00')).toBe(7);
    });
    it('00:00~08:00 = 6h (0~6)', () => {
        expect(calcNightHoursExact('00:00', '08:00')).toBe(6);
    });
});

describe('calcActualWorkHours', () => {
    it('09:00~18:00, 1h 휴게 = 8h', () => {
        expect(calcActualWorkHours('09:00', '18:00', 1)).toBe(8);
    });
    it('22:00~06:00, 1h 휴게 = 7h', () => {
        expect(calcActualWorkHours('22:00', '06:00', 1)).toBe(7);
    });
    it('09:00~13:30, 0.5h 휴게 = 4h', () => {
        expect(calcActualWorkHours('09:00', '13:30', 0.5)).toBe(4);
    });
});

describe('calcShiftTypeFields', () => {
    it('09:00~18:00 주간근무', () => {
        const result = calcShiftTypeFields('09:00', '18:00');
        expect(result.breakHours).toBe(1);      // 9h → 1h 휴게
        expect(result.actualWorkHours).toBe(8);   // 9-1=8
        expect(result.nightHours).toBe(0);
        expect(result.group).toBe('주간에만');
    });
    it('22:00~06:00 야간근무 — 야간에서 휴게 차감', () => {
        const result = calcShiftTypeFields('22:00', '06:00');
        expect(result.breakHours).toBe(0.5);     // 8h → 0.5h 휴게
        expect(result.actualWorkHours).toBe(7.5); // 8-0.5=7.5
        // 야간근로 = 야간겹침 8h − 휴게 0.5h (매뉴얼: 휴게는 전부 22~06시 내로 간주)
        expect(result.nightHours).toBe(7.5);
        expect(result.group).toBe('야간포함');
    });
    it('21:00~07:00 야간근무 (휴게 2h) — 매뉴얼 p.16 예시', () => {
        // 야간겹침 22~06 = 8h, 휴게 2h 차감 → 야간근로 6h
        const result = calcShiftTypeFields('21:00', '07:00', 2);
        expect(result.actualWorkHours).toBe(8);   // 10-2
        expect(result.nightHours).toBe(6);
    });
    it('수동 override 적용', () => {
        const result = calcShiftTypeFields('09:00', '18:00', 0.5, 0);
        expect(result.breakHours).toBe(0.5);
        expect(result.actualWorkHours).toBe(8.5);
        expect(result.nightHours).toBe(0);
    });
    it('야간 override는 차감 없이 그대로 사용', () => {
        const result = calcShiftTypeFields('22:00', '06:00', 0.5, 8);
        expect(result.nightHours).toBe(8);
    });
});
