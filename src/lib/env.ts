/**
 * 환경변수 값 정제
 *
 * 붙여넣기 과정에서 값 앞뒤에 섞이는 BOM(U+FEFF)·공백을 제거한다.
 * (오염된 .env / GitHub Secret으로도 안전.)
 *
 * BOM이 붙으면 값이 조용히 무효화된다 — API 키에 붙으면 auth 전체가 깨지고,
 * Sentry DSN에 붙으면 'Invalid Sentry Dsn'으로 에러 보고가 통째로 죽는다.
 * 실제로 두 번 발생했으므로 `VITE_` 값은 예외 없이 이 함수를 거친다.
 */
export const cleanEnv = (v: unknown): string | undefined => {
    if (typeof v !== 'string') return undefined;
    // trim()은 ECMAScript WhiteSpace(U+FEFF/BOM 포함)를 앞뒤에서 제거한다.
    return v.trim() || undefined;
};
