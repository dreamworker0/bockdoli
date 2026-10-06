/**
 * errors.ts
 * 복돌이 — unknown 에러 안전 접근 헬퍼
 *
 * strict 모드에서 catch 변수는 unknown이므로,
 * message/code 접근은 이 헬퍼를 통해 좁혀서 사용합니다.
 */

/** unknown 에러 → 사람이 읽을 메시지 */
export function getErrorMessage(err: unknown): string {
    if (err instanceof Error) return err.message;
    if (typeof err === 'string') return err;
    if (err && typeof err === 'object' && 'message' in err) {
        return String((err as { message: unknown }).message);
    }
    return String(err);
}

/**
 * Callable이 App Check 검증 실패로 거부됐을 때 안내 문구.
 * 서버가 enforceAppCheck로 거부하면 클라에는 'functions/unauthenticated'로 도착한다
 * (reCAPTCHA가 광고 차단기·사내 프록시·제한된 웹뷰에 막힌 경우 등).
 */
export const APP_CHECK_FAILED_MESSAGE =
    '보안 확인에 실패했습니다. 광고 차단 기능을 끄거나 Chrome·Safari 등 다른 브라우저에서 다시 시도해주세요.';

/** unknown 에러 → Firebase 스타일 에러 코드 ('auth/popup-blocked' 등), 없으면 '' */
export function getErrorCode(err: unknown): string {
    if (err && typeof err === 'object' && 'code' in err) {
        return String((err as { code: unknown }).code);
    }
    return '';
}
