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

/** unknown 에러 → Firebase 스타일 에러 코드 ('auth/popup-blocked' 등), 없으면 '' */
export function getErrorCode(err: unknown): string {
    if (err && typeof err === 'object' && 'code' in err) {
        return String((err as { code: unknown }).code);
    }
    return '';
}
