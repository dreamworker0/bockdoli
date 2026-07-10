import { useEffect } from 'react';

/**
 * 핸드폰에서만 세로모드를 잠그고, 태블릿에서는 자유 회전을 허용하는 훅.
 *
 * 기기 판별: 화면 짧은 변(물리 해상도 기준)이 600px 미만이면 핸드폰으로 판단.
 * Screen Orientation API(`screen.orientation.lock`)를 사용하며,
 * API가 지원되지 않거나 권한이 없는 환경에서는 조용히 무시합니다.
 */
export function useOrientationLock() {
    useEffect(() => {
        // PWA standalone 또는 fullscreen 모드에서만 lock이 작동
        const so = screen.orientation;
        if (!so || typeof so.lock !== 'function') return;

        // 물리 화면의 짧은 변으로 핸드폰/태블릿 구분
        const shortEdge = Math.min(window.screen.width, window.screen.height);
        const isTablet = shortEdge >= 600;

        if (isTablet) {
            // 태블릿: 혹시 이전에 잠긴 상태라면 해제
            so.unlock?.();
        } else {
            // 핸드폰: 세로모드 잠금
            so.lock('portrait-primary').catch(() => {
                // API 미지원이거나 권한 없음 — 무시
            });
        }
    }, []);
}
