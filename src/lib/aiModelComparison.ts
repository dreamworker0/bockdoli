/**
 * aiModelComparison.ts
 * 두 AI 모델을 동일한 프롬프트로 동시에 호출하고 결과를 비교하는 유틸리티
 */
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import app from './firebase';
import { buildPrompt, validateAiPattern } from './aiPattern';
import type {
    AiPatternInput,
    AiPatternResult,
    GeneratedShiftType,
    AiPatternSummary,
    PatternViolation,
    RawAiPatternResponse,
    RawAiShiftType,
} from './aiPattern';

// ========================
// 모델 정의
// ========================
export interface ModelConfig {
    id: string;
    label: string;
    model: string;
    thinkingLevel: string;
}

export const MODEL_A: ModelConfig = {
    id: 'current',
    label: 'Gemini 3 Flash (현재)',
    model: 'gemini-3-flash-preview',
    thinkingLevel: 'medium',
};

export const MODEL_B: ModelConfig = {
    id: 'lite',
    label: 'Gemini 3.1 Flash-Lite (신규)',
    model: 'gemini-3.1-flash-lite-preview',
    thinkingLevel: 'high',
};

// ========================
// 비교 결과 타입
// ========================
export interface ModelComparisonResult {
    modelConfig: ModelConfig;
    /** 응답 시간 (ms) */
    elapsedMs: number;
    /** AI 결과 */
    result: AiPatternResult;
    /** 검증 위반 */
    violations: PatternViolation[];
}

export interface ComparisonOutput {
    prompt: string;
    modelA: ModelComparisonResult;
    modelB: ModelComparisonResult;
}

// ========================
// 모델 인스턴스 생성
// ========================
function createModel(config: ModelConfig) {
    try {
        const ai = getAI(app, { backend: new GoogleAIBackend() });
        return getGenerativeModel(ai, {
            model: config.model,
            generationConfig: {
                thinkingConfig: { thinkingLevel: config.thinkingLevel },
            },
        });
    } catch (err) {
        console.error(`모델 초기화 실패 (${config.label}):`, err);
        return null;
    }
}

// ========================
// 단일 모델 호출
// ========================
async function callModel(
    config: ModelConfig,
    prompt: string,
    teamSize: number,
): Promise<ModelComparisonResult> {
    const model = createModel(config);
    if (!model) {
        return {
            modelConfig: config,
            elapsedMs: 0,
            result: {
                pattern: [],
                explanation: '',
                success: false,
                error: `${config.label} 모델 초기화 실패`,
            },
            violations: [],
        };
    }

    const startTime = performance.now();

    try {
        const aiResult = await model.generateContent(prompt);
        const elapsedMs = Math.round(performance.now() - startTime);
        const text = aiResult.response.text();

        // JSON 파싱 (코드블록 제거 + 문자열 내 줄바꿈 이스케이프)
        let jsonStr = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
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

            if (patternMatch) {
                const patternArr = patternMatch[1].split(',').map(s => s.trim().replace(/"/g, ''));
                let shiftTypesArr: RawAiShiftType[] = [];
                if (shiftTypesMatch) {
                    try { shiftTypesArr = JSON.parse(shiftTypesMatch[1]); } catch { /* ignore */ }
                }
                parsed = {
                    pattern: patternArr,
                    shiftTypes: shiftTypesArr,
                };
            } else {
                throw new Error('AI 응답을 파싱할 수 없습니다.');
            }
        }

        // 불가능한 조건 감지
        if (parsed.impossible === true) {
            return {
                modelConfig: config,
                elapsedMs,
                result: {
                    pattern: [],
                    explanation: '',
                    success: false,
                    impossible: true,
                    impossibleReason: parsed.reason || '',
                    impossibleSuggestion: parsed.suggestion || '',
                },
                violations: [],
            };
        }

        if (!Array.isArray(parsed.pattern) || parsed.pattern.length === 0) {
            return {
                modelConfig: config,
                elapsedMs,
                result: {
                    pattern: [],
                    explanation: '',
                    success: false,
                    error: 'AI가 유효한 패턴을 생성하지 못했습니다.',
                },
                violations: [],
            };
        }

        if (parsed.pattern.length % teamSize !== 0) {
            return {
                modelConfig: config,
                elapsedMs,
                result: {
                    pattern: parsed.pattern,
                    explanation: '',
                    success: false,
                    error: `패턴 길이(${parsed.pattern.length})가 직원 수(${teamSize})의 배수가 아닙니다.`,
                },
                violations: [],
            };
        }

        // 근무종류 파싱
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

        // summary 파싱
        const summary: AiPatternSummary | undefined = parsed.summary ? {
            name: parsed.summary.name || '교대 근무 패턴',
            cycleDays: Number(parsed.summary.cycleDays) || (parsed.pattern.length / teamSize),
            avgWeeklyHours: Number(parsed.summary.avgWeeklyHours) || 0,
            features: Array.isArray(parsed.summary.features) ? parsed.summary.features : [],
            caution: parsed.summary.caution || undefined,
        } : undefined;

        const result: AiPatternResult = {
            pattern: parsed.pattern,
            explanation: parsed.explanation || '',
            summary,
            success: true,
            generatedShiftTypes: generatedShiftTypes || undefined,
        };

        // 검증
        const violations = generatedShiftTypes
            ? validateAiPattern(result.pattern, teamSize, generatedShiftTypes)
            : [];

        return { modelConfig: config, elapsedMs, result, violations };

    } catch (err) {
        const elapsedMs = Math.round(performance.now() - startTime);
        return {
            modelConfig: config,
            elapsedMs,
            result: {
                pattern: [],
                explanation: '',
                success: false,
                error: err instanceof Error ? err.message : 'AI 호출 중 오류가 발생했습니다.',
            },
            violations: [],
        };
    }
}

// ========================
// 비교 실행 (병렬)
// ========================
export async function compareModels(input: AiPatternInput): Promise<ComparisonOutput> {
    const prompt = buildPrompt(input);

    const [modelA, modelB] = await Promise.all([
        callModel(MODEL_A, prompt, input.teamSize),
        callModel(MODEL_B, prompt, input.teamSize),
    ]);

    return { prompt, modelA, modelB };
}
