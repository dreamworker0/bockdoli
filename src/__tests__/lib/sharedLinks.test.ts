/**
 * sharedLinks.test.ts — 공유 근무표 스냅샷 추출 테스트
 */
import { describe, it, expect } from 'vitest';
import { buildRosterSnapshot, SHARED_LINK_VALID_DAYS } from '../../lib/firestore/sharedLinks';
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

describe('buildRosterSnapshot', () => {
    it('이름과 표시 코드만 남긴다 (순서 유지)', () => {
        const snap = buildRosterSnapshot(roster);
        expect(snap).toEqual([
            { employeeName: '김복지', days: [{ code: '주' }, { code: '' }, { code: '휴' }] },
            { employeeName: '이돌봄', days: [{ code: '야' }, { code: '비' }, { code: '' }] },
        ]);
    });

    it('employeeId·originalCode·수동변경 플래그·hourOverrides를 노출하지 않는다', () => {
        const snap = buildRosterSnapshot(roster);
        const json = JSON.stringify(snap);
        expect(json).not.toContain('emp-1');
        expect(json).not.toContain('originalCode');
        expect(json).not.toContain('isManuallyChanged');
        expect(json).not.toContain('actualWorkHours');
    });

    it('직원이 없으면 빈 배열', () => {
        expect(buildRosterSnapshot({ ...roster, employees: [] })).toEqual([]);
    });
});

describe('SHARED_LINK_VALID_DAYS', () => {
    it('firestore.rules 상한(90일)보다 짧다', () => {
        expect(SHARED_LINK_VALID_DAYS).toBeGreaterThan(0);
        expect(SHARED_LINK_VALID_DAYS).toBeLessThan(90);
    });
});
