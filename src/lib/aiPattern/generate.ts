/**
 * aiPattern/generate.ts
 * Firebase AI Logic 기반 근무 패턴 생성 (단발 생성 / AI 자기 검증 / 피드백 반복 생성)
 */
import { getModel } from './model';
import { buildPrompt, buildFeedbackPrompt } from './prompts';
import { parseAiPatternResponse } from './parse';
import { validateAiPattern } from './validate';
import type {
    AiPatternInput,
    AiPatternResult,
    AiPatternWithFeedbackResult,
    GeneratedShiftType,
    PatternViolation,
} from './types';

// ========================
// AI 패턴 생성
// ========================

export async function generateAiPattern(input: AiPatternInput): Promise<AiPatternResult> {
    const model = getModel();
    if (!model) {
        return {
            pattern: [],
            explanation: '',
            success: false,
            error: 'Firebase AI Logic이 초기화되지 않았습니다. Firebase 콘솔에서 AI Logic을 활성화하세요.',
        };
    }

    try {
        const prompt = buildPrompt(input);
        const result = await model.generateContent(prompt);

        const text = result.response.text();
        return parseAiPatternResponse(text, input.teamSize);
    } catch (err) {
        console.error('AI 패턴 생성 실패:', err);
        return {
            pattern: [],
            explanation: '',
            success: false,
            error: err instanceof Error ? err.message : 'AI 호출 중 오류가 발생했습니다.',
        };
    }
}

// ========================
// AI 자기 검증 (사용자 조건)
// ========================

/**
 * AI에게 생성된 패턴이 사용자 조건을 만족하는지 검증 요청
 * constraints가 없으면 빈 배열 반환
 */
export async function validateWithAi(
    pattern: string[],
    teamSize: number,
    shiftTypes: GeneratedShiftType[],
    constraints: string | undefined,
): Promise<PatternViolation[]> {
    if (!constraints || !constraints.trim()) return [];

    const model = getModel();
    if (!model) return [];

    const cycleDays = pattern.length / teamSize;
    const rows: string[][] = [];
    for (let emp = 0; emp < teamSize; emp++) {
        rows.push(pattern.slice(emp * cycleDays, (emp + 1) * cycleDays));
    }

    const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];
    const patternTable = rows.map((row, i) =>
        `직원${i + 1}: ${row.map((c, d) => `${dayLabels[d % 7]}=${c}`).join(', ')}`
    ).join('\n');

    const shiftInfo = shiftTypes.map(st =>
        `${st.code}(${st.name}): ${st.startTime}~${st.endTime}, 야간${st.nightHours}h`
    ).join('\n');

    const prompt = `당신은 근무 패턴 검증 전문가입니다.

아래 근무 패턴이 사용자 요구 조건을 만족하는지 검증하세요.

## 근무종류
${shiftInfo}
비: 비번(휴일), 휴: 유급휴가

## 생성된 패턴 (${cycleDays}일 주기)
${patternTable}

## 사용자 요구 조건
${constraints}

## 검증 결과를 아래 JSON 형식으로만 응답하세요
{
  "satisfied": true 또는 false,
  "violations": [
    "위반 내용 1 (어떤 직원의 어떤 요일이 문제인지 구체적으로)",
    "위반 내용 2"
  ]
}

- 모든 조건이 만족되면 "satisfied": true, "violations": []
- 위반이 있으면 "satisfied": false와 구체적인 위반 내용
- JSON만 응답하세요. 다른 텍스트 없이.`;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonStr = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
        const parsed = JSON.parse(jsonStr);

        if (parsed.satisfied === false && Array.isArray(parsed.violations)) {
            return parsed.violations.map((msg: string) => ({
                type: 'error' as const,
                message: `[사용자 조건] ${msg}`,
            }));
        }
        return [];
    } catch (err) {
        console.warn('AI 자기 검증 실패 (무시):', err);
        return [];
    }
}

// ========================
// 피드백 기반 반복 생성
// ========================

/**
 * AI 패턴 생성 + 자동 검증 + 피드백 재생성 (최대 3회)
 */
export async function generateAiPatternWithFeedback(
    input: AiPatternInput,
    onRetry?: (attempt: number, violations: PatternViolation[]) => void,
): Promise<AiPatternWithFeedbackResult> {
    const MAX_ATTEMPTS = 3;
    let lastResult: AiPatternResult | null = null;
    let lastViolations: PatternViolation[] = [];

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        let result: AiPatternResult;

        if (attempt === 1 || !lastResult || !lastResult.success) {
            // 1차 시도 또는 이전 시도 실패 시: 기존 프롬프트로 생성
            result = await generateAiPattern(input);

            // 불가능한 조건이면 재시도 없이 즉시 반환
            if (result.impossible) {
                return {
                    ...result,
                    totalAttempts: attempt,
                    violations: [],
                };
            }
        } else {
            // 2차+ 시도: 피드백 프롬프트로 재생성
            const model = getModel();
            if (!model) {
                return {
                    ...lastResult,
                    totalAttempts: attempt,
                    violations: lastViolations,
                };
            }

            try {
                const feedbackPrompt = buildFeedbackPrompt(input, lastResult, lastViolations);
                const aiResult = await model.generateContent(feedbackPrompt);
                const text = aiResult.response.text();

                const parsed = parseAiPatternResponse(text, input.teamSize);

                if (!parsed.success) {
                    // 파싱 실패/불가능/패턴 무효 → 이전 결과 유지
                    result = { ...lastResult };
                } else {
                    result = {
                        ...parsed,
                        // 근무종류/고정행이 응답에 없으면 이전 결과의 값을 유지
                        generatedShiftTypes: parsed.generatedShiftTypes ?? lastResult.generatedShiftTypes ?? [],
                        fixedRows: parsed.fixedRows ?? lastResult.fixedRows,
                    };
                }
            } catch (err) {
                console.warn(`AI 피드백 재생성 시도 ${attempt} 실패:`, err);
                result = { ...lastResult };
            }
        }

        lastResult = result;

        // 성공한 경우에만 검증
        if (result.success && result.generatedShiftTypes) {
            const violations = validateAiPattern(
                result.pattern,
                input.teamSize,
                result.generatedShiftTypes,
            );

            const errors = violations.filter(v => v.type === 'error');
            lastViolations = violations;

            if (errors.length === 0) {
                // 오류 없음 → 성공
                return {
                    ...result,
                    totalAttempts: attempt,
                    violations: violations,
                };
            }

            // 오류 있지만 마지막 시도 → 그대로 반환
            if (attempt === MAX_ATTEMPTS) {
                return {
                    ...result,
                    totalAttempts: attempt,
                    violations: violations,
                };
            }

            // 오류 있고 재시도 가능 → 콜백 알림 후 반복
            onRetry?.(attempt, violations);
        } else if (!result.success) {
            // AI 호출 자체 실패 → 바로 반환
            return {
                ...result,
                totalAttempts: attempt,
                violations: [],
            };
        }
    }

    // fallback (도달하지 않음)
    return {
        ...(lastResult || { pattern: [], explanation: '', success: false, error: '알 수 없는 오류' }),
        totalAttempts: MAX_ATTEMPTS,
        violations: lastViolations,
    };
}
