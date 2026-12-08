/**
 * formatters.test.ts — formatPhoneNumber 유틸 함수 테스트
 */
import { describe, it, expect } from 'vitest';
import { formatPhoneNumber, isMobilePhone } from '../../lib/formatters';

describe('formatPhoneNumber', () => {
    it('숫자만 추출하여 포맷', () => {
        expect(formatPhoneNumber('01012345678')).toBe('010-1234-5678');
    });

    it('3자리 이하는 그대로', () => {
        expect(formatPhoneNumber('010')).toBe('010');
        expect(formatPhoneNumber('01')).toBe('01');
    });

    it('4~7자리는 앞 3자리-나머지', () => {
        expect(formatPhoneNumber('0101234')).toBe('010-1234');
    });

    it('비숫자 문자 제거', () => {
        expect(formatPhoneNumber('010-1234-5678')).toBe('010-1234-5678');
        expect(formatPhoneNumber('abc010def1234ghi5678')).toBe('010-1234-5678');
    });

    it('11자리 초과는 잘림', () => {
        expect(formatPhoneNumber('010123456789999')).toBe('010-1234-5678');
    });

    it('빈 문자열', () => {
        expect(formatPhoneNumber('')).toBe('');
    });
});

describe('isMobilePhone', () => {
    it('010·011 등 휴대폰 번호는 통과 (하이픈 유무 무관)', () => {
        expect(isMobilePhone('010-1234-5678')).toBe(true);
        expect(isMobilePhone('01012345678')).toBe(true);
        expect(isMobilePhone('011-123-4567')).toBe(true);
        expect(isMobilePhone(formatPhoneNumber('0191234567'))).toBe(true);
    });

    it('유선 번호·자릿수 부족·빈 값은 거부', () => {
        expect(isMobilePhone('02-123-4567')).toBe(false);
        expect(isMobilePhone('031-1234-5678')).toBe(false);
        expect(isMobilePhone('070-1234-5678')).toBe(false);
        expect(isMobilePhone('010-1234')).toBe(false);
        expect(isMobilePhone('010-123-4567')).toBe(false); // 010은 11자리

        expect(isMobilePhone('')).toBe(false);
    });
});
