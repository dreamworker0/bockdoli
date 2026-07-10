/**
 * aiPattern/model.ts
 * Firebase AI Logic (Gemini 3.1 Flash-Lite Preview) 모델 초기화
 */
import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import app from '../firebase';

// 모듈 레벨 캐시 — 최초 1회만 초기화
let _model: ReturnType<typeof getGenerativeModel> | null = null;

export function getModel() {
    if (!_model) {
        try {
            const ai = getAI(app, { backend: new GoogleAIBackend() });
            _model = getGenerativeModel(ai, {
                model: 'gemini-3.1-flash-lite-preview',
                generationConfig: {
                    thinkingConfig: { thinkingLevel: 'high' },
                },
            });
        } catch (err) {
            console.error('Firebase AI Logic 초기화 실패:', err);
            return null;
        }
    }
    return _model;
}
