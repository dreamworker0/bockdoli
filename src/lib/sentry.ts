import * as Sentry from '@sentry/react';
import { cleanEnv } from './env';

// cleanEnv 필수 — BOM이 섞이면 'Invalid Sentry Dsn'으로 SDK가 조용히 비활성화된다
const SENTRY_DSN = cleanEnv(import.meta.env.VITE_SENTRY_DSN);

/**
 * 로컬 호스트 여부.
 *
 * `vite preview`와 로컬 프로덕션 빌드는 MODE가 'production'이라 import.meta.env.DEV
 * 검사를 통과한다. 그래서 로컬에서 빌드 결과를 확인만 해도 프로덕션 Sentry에
 * 이벤트가 쌓인다(실제로 서비스 워커 오류가 localhost:4173에서 보고된 사례가 있다).
 * 호스트로 한 번 더 차단한다.
 */
function isLocalHost(): boolean {
    if (typeof location === 'undefined') return false;
    return /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost)$/.test(location.hostname);
}

export function initSentry() {
    if (!SENTRY_DSN) return;
    // 로컬(dev·preview)에서는 SDK 자체를 초기화하지 않는다 — 전역 핸들러도 붙지 않는다
    if (isLocalHost()) return;

    Sentry.init({
        dsn: SENTRY_DSN,
        environment: import.meta.env.MODE,
        // 프로덕션에서만 100% 샘플링, 개발 시 0%
        tracesSampleRate: import.meta.env.PROD ? 1.0 : 0,
        // 서드파티 에러 필터링
        ignoreErrors: [
            'ResizeObserver loop',
            'Non-Error promise rejection',
            'Network request failed',
            /is not a function or its return value is not iterable/,
            'Failed to get document because the client is offline',
            /FirebaseError.*unavailable/,
        ],
        beforeSend(event) {
            // 개발 환경에서는 전송하지 않음
            if (import.meta.env.DEV) return null;
            // 초기화 이후에 localhost로 옮겨가는 경우는 없지만, 이중 안전장치
            if (isLocalHost()) return null;
            return event;
        },
    });

    // 프로덕션에서 Web Vitals 수집
    if (import.meta.env.PROD) {
        reportWebVitals();
    }
}

export function captureError(error: unknown, context: Record<string, unknown> = {}) {
    if (SENTRY_DSN) {
        Sentry.captureException(error, { extra: context });
    }
    console.error(error);
}

/**
 * Web Vitals(LCP, FID, CLS, FCP, TTFB) 수집 → Sentry Custom Measurements
 */
function reportWebVitals() {
    import('web-vitals').then(({ onCLS, onFCP, onLCP, onTTFB, onINP }) => {
        const sendToSentry = (metric: { name: string; value: number }) => {
            Sentry.setMeasurement(metric.name, metric.value, metric.name === 'CLS' ? '' : 'millisecond');
        };
        onCLS(sendToSentry);
        onFCP(sendToSentry);
        onLCP(sendToSentry);
        onTTFB(sendToSentry);
        onINP(sendToSentry);
    }).catch(() => {
        // web-vitals 로드 실패 시 무시
    });
}
