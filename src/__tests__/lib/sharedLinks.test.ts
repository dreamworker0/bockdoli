/**
 * sharedLinks.test.ts — 공유 근무표 링크 테스트
 * (스냅샷 추출, 토큰 형식, 만료 계산, permission-denied → null 매핑)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../lib/firebaseDb', () => ({ db: {} }));
vi.mock('firebase/firestore', async (importOriginal) => {
    const actual = await importOriginal<typeof import('firebase/firestore')>();
    return {
        ...actual,
        doc: vi.fn(),
        setDoc: vi.fn().mockResolvedValue(undefined),
        getDoc: vi.fn(),
        serverTimestamp: vi.fn(() => 'server-timestamp'),
    };
});

import { getDoc } from 'firebase/firestore';
import {
    buildRosterSnapshot,
    createSharedLink,
    getSharedLink,
    SHARED_LINK_VALID_DAYS,
} from '../../lib/firestore/sharedLinks';
import type { CreateSharedLinkParams } from '../../lib/firestore/sharedLinks';
import type { MonthlyRoster } from '../../types';

const roster: MonthlyRoster = {
    year: 2026,
    month: 7,
    teamId: 'team-1',
    employees: [
        {
            employeeId: 'emp-1',
            employeeName: '김복지',
            days: [
                { code: '주', originalCode: '야', isManuallyChanged: true },
                { code: '', originalCode: '' },
                { code: '휴' },
            ],
        },
        {
            employeeId: 'emp-2',
            employeeName: '이돌봄',
            days: [{ code: '야' }, { code: '비' }, { code: '' }],
        },
    ],
    hourOverrides: { 'emp-1': { 0: { actualWorkHours: 10, memo: '연장' } } },
};

const params: CreateSharedLinkParams = {
    orgId: 'org-1',
    teamId: 'team-1',
    teamName: '생활1팀',
    year: 2026,
    month: 7,
    createdBy: 'uid-admin',
    roster,
};

describe('buildRosterSnapshot', () => {
    it('이름과 표시 코드만 남긴다 (순서 유지)', () => {
        const snap = buildRosterSnapshot(roster);
        expect(snap).toEqual([
            { employeeName: '김복지', days: [{ code: '주' }, { code: '' }, { code: '휴' }] },
            { employeeName: '이돌봄', days: [{ code: '야' }, { code: '비' }, { code: '' }] },
        ]);
    });

    it('employeeId·originalCode·수동변경 플래그·hourOverrides를 노출하지 않는다', () => {
        const json = JSON.stringify(buildRosterSnapshot(roster));
        expect(json).not.toContain('emp-1');
        expect(json).not.toContain('originalCode');
        expect(json).not.toContain('isManuallyChanged');
        expect(json).not.toContain('actualWorkHours');
    });

    it('직원이 없으면 빈 배열', () => {
        expect(buildRosterSnapshot({ ...roster, employees: [] })).toEqual([]);
    });
});

describe('createSharedLink', () => {
    it('토큰은 32자리 소문자 hex이고 호출마다 다르다', async () => {
        const a = await createSharedLink(params);
        const b = await createSharedLink(params);
        expect(a.id).toMatch(/^[0-9a-f]{32}$/);
        expect(b.id).toMatch(/^[0-9a-f]{32}$/);
        expect(a.id).not.toBe(b.id);
    });

    it(`expiresAt은 현재로부터 ${SHARED_LINK_VALID_DAYS}일 후이며 규칙 상한(90일) 이내다`, async () => {
        const before = Date.now();
        const link = await createSharedLink(params);
        const after = Date.now();
        const validMs = SHARED_LINK_VALID_DAYS * 24 * 60 * 60 * 1000;
        expect(link.expiresAt.toMillis()).toBeGreaterThanOrEqual(before + validMs);
        expect(link.expiresAt.toMillis()).toBeLessThanOrEqual(after + validMs);
        expect(link.expiresAt.toMillis()).toBeLessThan(before + 90 * 24 * 60 * 60 * 1000);
    });

    it('문서에는 스냅샷이, 반환값에는 토큰(id)이 담긴다', async () => {
        const link = await createSharedLink(params);
        expect(link.teamName).toBe('생활1팀');
        expect(link.roster).toEqual(buildRosterSnapshot(roster));
    });
});

describe('getSharedLink', () => {
    beforeEach(() => {
        vi.mocked(getDoc).mockReset();
    });

    it('permission-denied(만료/구버전)는 null로 매핑한다', async () => {
        vi.mocked(getDoc).mockRejectedValue(
            Object.assign(new Error('Missing or insufficient permissions.'), {
                code: 'permission-denied',
            }),
        );
        await expect(getSharedLink('a'.repeat(32))).resolves.toBeNull();
    });

    it('그 외 에러(unavailable 등)는 다시 던진다', async () => {
        vi.mocked(getDoc).mockRejectedValue(
            Object.assign(new Error('Backend unavailable'), { code: 'unavailable' }),
        );
        await expect(getSharedLink('a'.repeat(32))).rejects.toThrow('Backend unavailable');
    });

    it('문서가 없으면 null', async () => {
        vi.mocked(getDoc).mockResolvedValue({ exists: () => false } as never);
        await expect(getSharedLink('a'.repeat(32))).resolves.toBeNull();
    });
});

describe('SHARED_LINK_VALID_DAYS', () => {
    it('firestore.rules 상한(90일)보다 짧다', () => {
        expect(SHARED_LINK_VALID_DAYS).toBeGreaterThan(0);
        expect(SHARED_LINK_VALID_DAYS).toBeLessThan(90);
    });
});
