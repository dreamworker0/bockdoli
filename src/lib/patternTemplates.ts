/**
 * patternTemplates.ts
 * patterns.json 사전 정의 패턴 템플릿 로더
 * 
 * patterns.json이 대용량(~473KB)이므로 동적 import로 필요할 때만 로드합니다.
 */

// ========================
// 타입 정의
// ========================

export interface PatternTemplateShift {
    code: string;
    name: string;
    start: string;
    end: string;
    breakHours: number;
    workHours: number;
    nightHours?: number;
}

export interface PatternTemplate {
    id: string;
    name: string;
    category: string;
    teamSize: number;
    shiftTypes: PatternTemplateShift[];
    grid: string[][];        // [직원별][요일별] 근무코드
    notes?: string;
}

// ========================
// 로더
// ========================

let _cache: PatternTemplate[] | null = null;

/** 전체 템플릿 로드 (최초 1회만 import) */
async function loadAll(): Promise<PatternTemplate[]> {
    if (_cache) return _cache;
    try {
        const mod = await import('../../prepare/patterns.json');
        _cache = (mod.default || mod) as PatternTemplate[];
        return _cache;
    } catch (err) {
        console.error('패턴 템플릿 로드 실패:', err);
        return [];
    }
}

/** teamSize에 맞는 패턴 템플릿 목록 반환 */
export async function getTemplatesByTeamSize(size: number): Promise<PatternTemplate[]> {
    const all = await loadAll();
    return all.filter(t => t.teamSize === size);
}

/** 사용 가능한 teamSize 목록 반환 */
export async function getAvailableTeamSizes(): Promise<number[]> {
    const all = await loadAll();
    const sizes = new Set(all.map(t => t.teamSize));
    return Array.from(sizes).sort((a, b) => a - b);
}

/** 특정 템플릿 ID로 조회 */
export async function getTemplateById(id: string): Promise<PatternTemplate | null> {
    const all = await loadAll();
    return all.find(t => t.id === id) || null;
}
