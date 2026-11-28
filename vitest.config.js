import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: ['./src/__tests__/setup.ts'],
        // functions/test 는 에뮬레이터가 필요한 통합 테스트 — npm run test:emulator 로 따로 실행
        // .claude/ 는 Claude Code 세션 작업 폴더(worktree) — 다른 브랜치 사본이라 테스트 대상이 아니다
        exclude: ['**/node_modules/**', '**/e2e/**', 'functions/**', '.claude/**'],
    },
});
