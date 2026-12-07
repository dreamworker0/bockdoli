---
description: 프론트엔드(Hosting)만 Firebase에 배포
---

// turbo-all

> ⚠️ **반드시 Node 24 LTS를 사용해야 합니다.**

1. Switch to Node 24 LTS:
```
fnm use 24
```
Working directory: `.`

2. Verify Node version (반드시 v24.x 확인):
```
node --version
```
Working directory: `.`

3. Build for production (Node 24 래핑 — `fnm use`는 단계 간에 유지되지 않을 수 있음):
```
fnm exec --using 24 -- npm.cmd run build
```
Working directory: `.`

4. Deploy Hosting only:
```
firebase deploy --only hosting
```
Working directory: `.`
