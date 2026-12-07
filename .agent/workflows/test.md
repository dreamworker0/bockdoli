---
description: 단위 테스트(Vitest)와 E2E 테스트(Playwright)를 한번에 실행
---

// turbo-all

1. Run unit tests (Vitest, Node 24 래핑):
```
fnm exec --using 24 -- npm.cmd run test
```
Working directory: `.`

2. Run E2E tests (Playwright, Node 24 래핑 — dev 서버 실행 필요):
```
fnm exec --using 24 -- npm.cmd run test:e2e
```
Working directory: `.`
