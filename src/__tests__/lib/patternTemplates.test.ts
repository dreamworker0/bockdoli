import { describe, it, expect } from 'vitest';
import {
    getTemplatesByTeamSize,
    getTemplateById,
    getAvailableTeamSizes,
} from '../../lib/patternTemplates';

// 실제 patterns.json을 로드하여 구조적 무결성을 검증
// (473KB JSON이지만 테스트 환경에서는 허용 가능)

describe('getTemplatesByTeamSize', () => {
    it('teamSize 6은 1개 이상 반환', async () => {
        const results = await getTemplatesByTeamSize(6);
        expect(results.length).toBeGreaterThan(0);
        results.forEach(t => expect(t.teamSize).toBe(6));
    });

    it('존재하지 않는 teamSize → 빈 배열', async () => {
        const results = await getTemplatesByTeamSize(999);
        expect(results).toHaveLength(0);
    });

    it('반환된 템플릿의 필수 필드 존재', async () => {
        const results = await getTemplatesByTeamSize(6);
        for (const t of results) {
            expect(t.id).toBeTruthy();
            expect(t.name).toBeTruthy();
            expect(t.category).toBeTruthy();
            expect(typeof t.teamSize).toBe('number');
            expect(Array.isArray(t.shiftTypes)).toBe(true);
            expect(Array.isArray(t.grid)).toBe(true);
        }
    });
});

describe('getTemplateById', () => {
    it('첫 번째 템플릿을 ID로 조회 가능', async () => {
        const all = await getTemplatesByTeamSize(6);
        if (all.length === 0) return; // 데이터 없으면 스킵

        const tpl = await getTemplateById(all[0].id);
        expect(tpl).not.toBeNull();
        expect(tpl!.id).toBe(all[0].id);
    });

    it('존재하지 않는 ID → null', async () => {
        const tpl = await getTemplateById('nonexistent-id-xyz');
        expect(tpl).toBeNull();
    });
});

describe('getAvailableTeamSizes', () => {
    it('오름차순 정렬', async () => {
        const sizes = await getAvailableTeamSizes();
        expect(sizes.length).toBeGreaterThan(0);
        for (let i = 1; i < sizes.length; i++) {
            expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
        }
    });

    it('중복 없이 고유 값만 존재', async () => {
        const sizes = await getAvailableTeamSizes();
        const unique = new Set(sizes);
        expect(unique.size).toBe(sizes.length);
    });
});

describe('캐싱', () => {
    it('연속 호출 시 동일 결과 (캐싱 정상)', async () => {
        const first = await getTemplatesByTeamSize(6);
        const second = await getTemplatesByTeamSize(6);
        expect(first).toEqual(second);
    });
});
