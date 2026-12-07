---
description: npm 의존성 업데이트 후 빌드/테스트 검증
---

> ⚠️ 업데이트 전 반드시 현재 빌드가 정상인지 확인한다.

1. Check outdated packages:
// turbo
```
npm outdated
```
Working directory: `.`

2. Update packages (minor/patch only):
```
npm update
```
Working directory: `.`

3. Check for unused dependencies:
// turbo
```
npx -y depcheck --ignores="@types/*,autoprefixer,postcss,tailwindcss,@eslint/*,globals,eslint-plugin-*"
```
Working directory: `.`

4. Run lint:
// turbo
```
npm run lint
```
Working directory: `.`

5. Run unit tests (Node 24 래핑):
// turbo
```
fnm exec --using 24 -- npm.cmd run test
```
Working directory: `.`

6. Verify production build (Node 24 래핑):
// turbo
```
fnm exec --using 24 -- npm.cmd run build
```
Working directory: `.`

7. Also check functions/ dependencies:
// turbo
```
npm outdated
```
Working directory: `functions`
