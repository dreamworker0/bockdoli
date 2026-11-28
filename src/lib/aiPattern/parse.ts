/**
 * aiPattern/parse.ts
 * AI 응답 텍스트 → AiPatternResult 파싱 (공용)
 */
import type { AiPatternResult, AiPatternSummary, GeneratedShiftType, RawAiPatternResponse, RawAiShiftType } from './types';

/**
 * AI 응답 텍스트를 파싱하여 AiPatternResult로 변환
 * - 코드블록 제거 + 문자열 내 줄바꿈 이스케이프
 * - JSON.parse 실패 시 정규식 fallback
 * - shiftTypes / summary / fixedRows 매핑
 * @throws JSON도 정규식도 파싱 불가능한 경우 Error
 */
export function parseAiPatternResponse(text: string, teamSize: number): AiPatternResult {
    // JSON 파싱 (코드블록 제거 + 문자열 내 줄바꿈 이스케이프)
    let jsonStr = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

    // JSON 문자열 값 내의 raw 줄바꿈을 \\n으로 이스케이프
    jsonStr = jsonStr.replace(/"(?:[^"\\]|\\.)*"/g, (match) => {
        return match.replace(/\n/g, '\\n').replace(/\r/g, '\\r');
    });

    let parsed: RawAiPatternResponse;
    try {
        parsed = JSON.parse(jsonStr) as RawAiPatternResponse;
    } catch {
        // fallback: 정규식으로 개별 추출 시도
        const patternMatch = jsonStr.match(/"pattern"\s*:\s*\[([^\]]+)\]/);
        const shiftTypesMatch = jsonStr.match(/"shiftTypes"\s*:\s*(\[[\s\S]*?\])\s*,\s*"pattern"/);
        const explanationMatch = jsonStr.match(/"explanation"\s*:\s*"([\s\S]*?)"\s*\}?\s*$/);

        if (patternMatch) {
            const patternArr = patternMatch[1].split(',').map(s => s.trim().replace(/"/g, ''));
            let shiftTypesArr: RawAiShiftType[] = [];
            if (shiftTypesMatch) {
                try { shiftTypesArr = JSON.parse(shiftTypesMatch[1]); } catch { /* ignore */ }
            }
            parsed = {
                pattern: patternArr,
                shiftTypes: shiftTypesArr,
                explanation: explanationMatch ? explanationMatch[1].replace(/\\n/g, '\n') : '패턴이 생성되었습니다.',
            };
        } else {
            throw new Error('AI 응답을 파싱할 수 없습니다. 다시 시도해 주세요.');
        }
    }

    // 불가능한 조건 감지
    if (parsed.impossible === true) {
        return {
            pattern: [],
            explanation: '',
            success: false,
            impossible: true,
            impossibleReason: parsed.reason || '요청하신 조건을 동시에 만족하는 패턴을 만들 수 없습니다.',
            impossibleSuggestion: parsed.suggestion || '',
        };
    }

    if (!Array.isArray(parsed.pattern) || parsed.pattern.length === 0) {
        return {
            pattern: [],
            explanation: '',
            success: false,
            error: 'AI가 유효한 패턴을 생성하지 못했습니다.',
        };
    }

    // 패턴 길이 검증 (teamSize 배수)
    if (parsed.pattern.length % teamSize !== 0) {
        return {
            pattern: parsed.pattern,
            explanation: parsed.explanation || '',
            success: false,
            error: `패턴 길이(${parsed.pattern.length})가 직원 수(${teamSize})의 배수가 아닙니다.`,
        };
    }

    // AI가 생성한 근무종류 파싱
    const generatedShiftTypes: GeneratedShiftType[] | undefined = Array.isArray(parsed.shiftTypes)
        ? parsed.shiftTypes
            .filter((st: RawAiShiftType) => !['비', '휴'].includes(st.code ?? ''))
            .map((st: RawAiShiftType) => ({
                code: st.code || '',
                name: st.name || '',
                startTime: st.startTime || '09:00',
                endTime: st.endTime || '18:00',
                breakHours: Number(st.breakHours) || 1,
                nightHours: Number(st.nightHours) || 0,
            }))
        : undefined;

    // summary 파싱 (구조화된 요약)
    const summary: AiPatternSummary | undefined = parsed.summary ? {
        name: parsed.summary.name || '교대 근무 패턴',
        cycleDays: Number(parsed.summary.cycleDays) || (parsed.pattern.length / teamSize),
        avgWeeklyHours: Number(parsed.summary.avgWeeklyHours) || 0,
        features: Array.isArray(parsed.summary.features) ? parsed.summary.features : [],
        caution: parsed.summary.caution || undefined,
    } : undefined;

    // fixedRows 파싱
    const fixedRows: number[] = Array.isArray(parsed.fixedRows)
        ? parsed.fixedRows.filter((v): v is number => typeof v === 'number')
        : [];

    return {
        pattern: parsed.pattern,
        explanation: parsed.explanation || '',
        summary,
        success: true,
        generatedShiftTypes: generatedShiftTypes || undefined,
        fixedRows: fixedRows.length > 0 ? fixedRows : undefined,
    };
}
