import { defineConfig } from 'vitest/config';

/**
 * 에뮬레이터 통합 테스트 전용 설정 — scripts/run-emulator-tests.ts 가 emulators:exec 안에서 실행한다.
 * 일반 단위 테스트(vitest.config.js)와 분리: 에뮬레이터 없이는 돌 수 없기 때문이다.
 */
export default defineConfig({
    test: {
        environment: 'node',
        globals: true,
        include: ['functions/test/**/*.test.ts'],
        setupFiles: ['./functions/test/setup.ts'],
        // 모든 파일이 같은 에뮬레이터 데이터를 공유하므로 파일 단위 병렬 실행을 끈다
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 30_000,
    },
});
