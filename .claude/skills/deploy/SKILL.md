---
name: deploy
description: 복돌이 프로덕션 빌드 및 Firebase 배포 절차. 배포/deploy 요청 시 사용.
---

# 배포 절차

## 기본: GitHub Actions (WSL 셀프호스티드 러너)

main에 머지하면 `.github/workflows/deploy.yml`이 WSL 러너(`DEPLOY_RUNNER=bockdoli`)에서
**Functions · Firestore Rules · Storage Rules · Hosting**을 배포한다(Firestore 인덱스 제외).

- 수동(비상) 배포: `gh workflow run deploy.yml` → `gh run list --workflow=deploy.yml`로 확인
- PC가 꺼져 있으면: `gh variable delete DEPLOY_RUNNER` (호스티드 `ubuntu-latest`로 복귀)
- `functions/.env`를 바꿨다면 먼저 시크릿 갱신:
  `Get-Content functions\.env -Raw | gh secret set FUNCTIONS_ENV_FILE`
- 실패 시 잡 로그의 "배포 실패 원인 덤프" 그룹(firebase-debug.log, Cloud Build 링크)을 본다.
- 배포 후 `firebase.cmd functions:log --limit 50`으로 에러 확인 (Functions 변경 시).

## 로컬 배포 (인덱스 변경 또는 Actions를 쓸 수 없을 때만)

> ⚠️ **반드시 Node 22로 빌드한다.** Node 24는 Rollup 스택 오버플로우로 크래시한다.

1. 빌드: `fnm exec --using 22 -- npm.cmd run build`
2. 배포: `firebase.cmd deploy --except firestore:indexes --non-interactive`
   - Functions만: `firebase.cmd deploy --only functions`
   - Hosting만: `firebase.cmd deploy --only hosting`
   - 보안 규칙만: `firebase.cmd deploy --only firestore:rules,storage`
   - 인덱스는 `firestore.indexes.json` 변경 시에만: `firebase.cmd deploy --only firestore:indexes`
