import { describe, it, expect } from 'vitest';
import { cleanEnv } from '../../lib/env';

// BOM은 리터럴로 쓰면 눈에 보이지 않고 lint(no-irregular-whitespace)도 걸리므로 escape로 표기한다
const BOM = '\uFEFF';

describe('cleanEnv', () => {
    it('값 앞의 BOM(U+FEFF)을 제거한다', () => {
        // 실제 장애 재현: VITE_SENTRY_DSN 앞에 BOM이 붙어 'Invalid Sentry Dsn'으로 SDK가 죽었다
        const dsn = 'https://abc123@o123.ingest.us.sentry.io/456';
        expect(cleanEnv(`${BOM}${dsn}`)).toBe(dsn);
    });

    it('값 뒤의 BOM·개행·공백을 제거한다', () => {
        expect(cleanEnv(`AIzaSyExample${BOM}`)).toBe('AIzaSyExample');
        expect(cleanEnv('  AIzaSyExample\r\n')).toBe('AIzaSyExample');
    });

    it('정상 값은 그대로 반환한다', () => {
        expect(cleanEnv('AIzaSyExample')).toBe('AIzaSyExample');
    });

    it('빈 값·공백만 있는 값·비문자열은 undefined를 반환한다', () => {
        expect(cleanEnv('')).toBeUndefined();
        expect(cleanEnv('   ')).toBeUndefined();
        expect(cleanEnv(BOM)).toBeUndefined();
        expect(cleanEnv(undefined)).toBeUndefined();
        expect(cleanEnv(null)).toBeUndefined();
        expect(cleanEnv(123)).toBeUndefined();
    });
});
