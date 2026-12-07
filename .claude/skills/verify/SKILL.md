---
name: verify
description: 복돌이 코드 변경을 엔드투엔드로 검증하는 프로젝트 verify 절차. 커밋 전 변경 사항 검증에 사용.
---

# 복돌이 변경 검증 절차

모든 명령은 **Node 24**로 실행한다 (`fnm exec --using 24 -- ...`, PowerShell에서는 `npm.cmd`/`npx.cmd`).

## 1. 정적 검증 (모든 변경)

```powershell
fnm exec --using 24 -- npx.cmd tsc --noEmit
fnm exec --using 24 -- npm.cmd run lint
fnm exec --using 24 -- npx.cmd vitest run
```

## 2. 변경 유형별 추가 검증

| 변경 대상 | 검증 방법 |
|-----------|-----------|
| 정산 로직 (`settlementCalc` 등) | `/verify-settlement` 스킬 절차 수행 |
| UI 컴포넌트 | dev 서버(`npm.cmd run dev`, 기본 포트 5173) 띄우고 해당 화면 확인 — 라이트/다크 모드 모두. 가능하면 `npm.cmd run test:e2e` (Playwright, dev 서버 필요) |
| `firestore.rules` | `firebase deploy --only firestore:rules --dry-run`으로 문법 검증. 역할별(admin/employee/타기관) 접근 시나리오 점검 |
| Cloud Functions | `cd functions; npm run build`로 tsc 컴파일 확인 |
| PWA/서비스워커 | `npm.cmd run build` 후 `npm.cmd run preview`로 확인 (dev 서버에선 SW 비활성) |

## 3. 빌드 확인 (배포 전 또는 의존성/설정 변경 시)

```powershell
fnm exec --using 24 -- npm.cmd run build
```

postbuild의 번들 크기 검사까지 통과해야 한다.
