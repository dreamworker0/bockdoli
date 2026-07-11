/**
 * inviteCode.test.ts — 초대 코드 생성기 테스트 (CSPRNG 10자리, 혼동 문자 제외)
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../lib/firebase', () => ({ db: {} }));

import { generateInviteCode } from '../../lib/firestore/organizations';
import { INVITE_CODE_LENGTH, INVITE_CODE_CHARS } from '../../lib/constants';

describe('generateInviteCode', () => {
    it('길이가 INVITE_CODE_LENGTH(10)와 일치한다', () => {
        expect(generateInviteCode()).toHaveLength(INVITE_CODE_LENGTH);
    });

    it('허용 문자셋만 사용한다 (혼동 문자 I/L/O/0/1 미포함)', () => {
        const allowed = new RegExp(`^[${INVITE_CODE_CHARS}]{${INVITE_CODE_LENGTH}}$`);
        for (let i = 0; i < 200; i++) {
            const code = generateInviteCode();
            expect(code).toMatch(allowed);
            expect(code).not.toMatch(/[ILO01]/);
        }
    });

    it('서버 검증 regex(joinOrganization의 ^[A-Z0-9]{10}$)를 통과한다', () => {
        for (let i = 0; i < 50; i++) {
            expect(generateInviteCode()).toMatch(/^[A-Z0-9]{10}$/);
        }
    });

    it('호출마다 서로 다른 코드를 생성한다', () => {
        const codes = new Set(Array.from({ length: 100 }, () => generateInviteCode()));
        expect(codes.size).toBe(100);
    });

    it('모든 허용 문자가 실제로 등장할 수 있다 (커버리지)', () => {
        const seen = new Set<string>();
        for (let i = 0; i < 500 && seen.size < INVITE_CODE_CHARS.length; i++) {
            for (const ch of generateInviteCode()) seen.add(ch);
        }
        expect(seen.size).toBe(INVITE_CODE_CHARS.length);
    });

    it('모듈러 편향 제거: 임계값(248) 이상 바이트는 버려진다', () => {
        // 문자셋 31자 → maxUnbiased=248. 첫 바이트 248은 버려지고 이후 0바이트들이 채워져야 한다.
        // 248이 잘못 채택되면 CHARS[248 % 31]=CHARS[3]='D'가 첫 글자가 되어 실패한다.
        const feed = [248, ...new Array(64).fill(0)];
        const spy = vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(
            (arr: ArrayBufferView) => {
                const u8 = arr as Uint8Array;
                u8.set(feed.slice(0, u8.length));
                return arr;
            },
        );
        try {
            expect(generateInviteCode()).toBe(INVITE_CODE_CHARS[0].repeat(INVITE_CODE_LENGTH));
        } finally {
            spy.mockRestore();
        }
    });
});
