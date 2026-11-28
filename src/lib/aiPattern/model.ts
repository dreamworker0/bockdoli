/**
 * aiPattern/model.ts
 * Firebase AI Logic 근무패턴 생성 모델 초기화
 *
 * 모델: gemini-4-hydrogen, thinkingLevel MEDIUM (2026-11-28 선정)
 * 선정 근거 — 앱의 실제 buildPrompt·parse·validateAiPattern으로 후보 6개 모델을 시나리오 3개×2회 비교:
 *  - gemini-4-hydrogen(MEDIUM): 6/6 무결(근로기준법 오류 0·사용자 조건 위반 0), 응답 중앙값 24초, 건당 약 $0.05
 *  - gemini-4-hydrogen(HIGH): 6/6 무결이지만 중앙값 77초 / LOW: 11초지만 6건 중 2건 주말 균등 조건 위반
 *  - gemini-4-neon·carbon: 품질은 좋으나 2~5분 소요(carbon은 SDK 3분 제한 초과 위험), 건당 $0.3 이상
 *  - gemini-4-argon: 10초로 빠르나 2건 조건 위반 / gemini-3.8-flash: 1건 위반, 중앙값 70초
 *  - 이전 gemini-3.1-flash-lite-preview: 3/6 무결(24시간 야간 공백 오류 포함), 공식 문서상 종료(Shut down) 모델
 * hydrogen은 Gemini 4 중 유일하게 Blaze 없이도 쓸 수 있고 종료 예정일이 없다.
 * 모델을 바꿀 때는 src/lib/aiModelComparison.ts(슈퍼관리자 비교 도구)로 같은 프롬프트를 비교해 본다.
 */
import { getAI, getGenerativeModel, GoogleAIBackend, ThinkingLevel } from 'firebase/ai';
import app from '../firebase';

export const PATTERN_MODEL = 'gemini-4-hydrogen';
export const PATTERN_THINKING_LEVEL = ThinkingLevel.MEDIUM;

// 모듈 레벨 캐시 — 최초 1회만 초기화
let _model: ReturnType<typeof getGenerativeModel> | null = null;

export function getModel() {
    if (!_model) {
        try {
            const ai = getAI(app, { backend: new GoogleAIBackend() });
            _model = getGenerativeModel(ai, {
                model: PATTERN_MODEL,
                generationConfig: {
                    thinkingConfig: { thinkingLevel: PATTERN_THINKING_LEVEL },
                },
            });
        } catch (err) {
            console.error('Firebase AI Logic 초기화 실패:', err);
            return null;
        }
    }
    return _model;
}
