/**
 * 인앱 브라우저 감지 & 외부 브라우저 유도 유틸리티
 *
 * 카카오톡, 네이버, Instagram, Facebook 등의 인앱 브라우저에서
 * Google OAuth 등이 정상 작동하지 않으므로, 외부 브라우저로 유도한다.
 */

/** 인앱 브라우저 여부 감지 (카카오톡, 네이버, Instagram, Facebook, LINE, Twitter 등) */
export function isInAppBrowser(): boolean {
    const ua = navigator.userAgent || '';
    return /KAKAOTALK|NAVER|Line|Instagram|FB_IAB|FBAN|FBAV|Twitter|wv/i.test(ua);
}

/** 외부 브라우저로 현재 URL 열기 */
export function openInExternalBrowser(): void {
    const url = window.location.href;
    if (/Android/i.test(navigator.userAgent)) {
        // Android: intent scheme으로 Chrome 등 외부 브라우저 실행
        window.location.href = `intent://${url.replace(/https?:\/\//, '')}#Intent;scheme=https;end`;
    } else {
        // iOS 등: _system 혹은 _blank로 외부 열기 시도
        window.open(url, '_system');
    }
}

/** URL을 클립보드에 복사 (fallback 포함) */
export async function copyUrlToClipboard(): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(window.location.href);
        return true;
    } catch {
        return false;
    }
}
