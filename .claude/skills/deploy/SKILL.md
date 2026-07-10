---
name: deploy
description: 복돌이 프로덕션 빌드 및 Firebase 배포 절차. 배포/deploy 요청 시 사용.
---

# 배포 절차

> ⚠️ **반드시 Node 22로 빌드한다.** Node 24는 Rollup 스택 오버플로우로 크래시한다.

1. 빌드: `fnm exec --using 22 -- npm.cmd run build`
2. 배포: `firebase deploy --except firestore:indexes --non-interactive`
   - Functions만: `firebase deploy --only functions`
   - Hosting만: `firebase deploy --only hosting`
   - 보안 규칙만: `firebase deploy --only firestore:rules,storage`
   - 인덱스는 `firestore.indexes.json` 변경 시에만: `firebase deploy --only firestore:indexes`
3. 배포 후 `firebase functions:log --limit 50`으로 에러 확인 (Functions 배포 시).

세부 변형 워크플로우는 `.agent/workflows/deploy*.md` 참조.
