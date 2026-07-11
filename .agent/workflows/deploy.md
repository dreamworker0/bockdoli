---
description: 복돌이 프로덕션 빌드 및 배포
---

// turbo-all

> ⚠️ **반드시 Node 22 LTS를 사용해야 합니다.** Node 24에서는 Rollup 스택 오버플로우가 발생합니다.

1. Verify Node version (반드시 v22.x 확인):
```
node --version
```
Working directory: `.`

2. Build for production (Node 22 래핑):
```
fnm exec --using 22 -- npm.cmd run build
```
Working directory: `.`

3. Deploy all except Firestore indexes (인덱스는 변경 시에만 별도 배포):
```
firebase deploy --except firestore:indexes --non-interactive
```
Working directory: `.`

4. (실패 시) Functions만 재배포:
```
firebase deploy --only functions --non-interactive
```
Working directory: `.`

> 💡 **인덱스 배포가 필요할 때만**: `firebase deploy --only firestore:indexes`
