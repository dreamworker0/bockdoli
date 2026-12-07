# 복돌이 (bockdoli)

복지시설 교대근무 관리 SaaS. React 19 + TypeScript(strict) + Vite 8 + TailwindCSS v4 + Firebase(Firestore/Auth/Functions/Hosting), PWA. 프론트는 `src/`, 백엔드는 `functions/src/*.ts`(Cloud Functions, 서울 리전).

## ⚠️ Node 24 필수 (가장 중요한 제약)

빌드·테스트·배포는 **반드시 Node 24**로 실행한다. CI·배포 워크플로(`node-version: 24`)와 Cloud Functions 런타임(`nodejs24`, `functions/package.json` engines)이 모두 24다. 2026-12에 Node 22(2027-04-30 지원 종료, Functions `nodejs22`는 2027-10-31 폐지)에서 전환했다. 예전의 "Node 24는 Rollup 크래시" 제약은 Vite 8(Rolldown)에서 재현되지 않는다. 이 머신은 fnm을 사용하므로 PowerShell에서 다음 형태로 래핑한다(`.cmd` 확장자 필요):

```powershell
fnm exec --using 24 -- npm.cmd run build
fnm exec --using 24 -- npx.cmd vitest run
fnm exec --using 24 -- npx.cmd tsc --noEmit
```

## 명령어

| 작업 | 명령 (Node 24 래핑 필수) |
|------|------|
| 개발 서버 | `fnm exec --using 24 -- npm.cmd run dev` |
| 빌드 | `fnm exec --using 24 -- npm.cmd run build` (prebuild: SW 설정 생성, postbuild: 번들 크기 검사) |
| 단위 테스트 | `fnm exec --using 24 -- npx.cmd vitest run` |
| 에뮬레이터 테스트 (보안 규칙 + Functions) | `fnm exec --using 24 -- npm.cmd run test:emulator` — Java 21 필요. 테스트는 `functions/test/`. 로컬에서 전역 firebase를 쓰려면 먼저 `$env:FIREBASE_CLI='firebase.cmd'` |
| 타입체크 | `fnm exec --using 24 -- npx.cmd tsc --noEmit` |
| 린트 | `fnm exec --using 24 -- npm.cmd run lint` |
| E2E | `fnm exec --using 24 -- npm.cmd run test:e2e` (dev 서버 실행 중이어야 함) |
| 배포 | 자동: main 머지 시 `deploy.yml`이 Functions·Rules·Storage·Hosting 배포. 수동 비상 배포: `gh workflow run deploy.yml`. 로컬 배포는 Firestore 인덱스 변경 시에만 `firebase deploy --only firestore:indexes` |

> **로컬 App Check**: dev 서버는 reCAPTCHA 대신 디버그 토큰으로 App Check를 통과한다. 토큰은 `.env.local`의 `VITE_APPCHECK_DEBUG_TOKEN`(커밋 금지)이고, Firebase 콘솔 App Check > 앱 > 디버그 토큰 관리에 `local-dev (날짜)` 이름으로 등록돼 있다. 없거나 등록이 빠지면 `exchangeDebugToken` 403 → Callable·Firestore가 거부된다. 새 PC에서는 UUID를 새로 만들어 같은 곳에 등록하고, 쓰지 않는 토큰은 콘솔에서 지운다(디버그 토큰은 App Check를 통과시키는 비밀값이다).

## 🧮 정산(수당 계산) 변경 시 필수 절차

`src/lib/settlementCalc.ts`, `calculations.ts`, `overtimeOptimizer.ts`, `validators.ts`를 수정하면:

1. 관련 vitest를 반드시 실행한다.
2. **원본 수치와 대조한다**: `docs/manual.pdf`(pypdf로 텍스트 추출 가능, poppler 설치됨) + `docs/roster.xlsx`가 기준. `/verify-settlement` 스킬 참조.
3. 결과 수치가 바뀌면 의도된 변경인지 확인하고 `CHANGELOG.md`에 기록한다.

참고: 2026-07에 정산 로직이 **의도적으로** 변경됨(연장근로 일 8h 기준 복원, 휴일 이중계상 제거, 유연근무제 역일수 기준). 과거 수치와 다르다고 무조건 버그가 아니다 — `CHANGELOG.md`와 `docs/2026-07-01개선사항.md` 참조.

## 절대 규칙

- `alert()` / `confirm()` / `prompt()` **금지** → `useToast` 훅, `ConfirmModal` 컴포넌트 사용
- 인라인 색상엔 **`dark:` 변형 필수** (공통 클래스 `glass-card`, `btn-*`, `badge-*`, `input-field`는 이미 포함)
- 모든 Firestore 쿼리에 `organizationId` 격리 조건 필수 (멀티테넌트)
- 새 npm 라이브러리 추가 금지 — 기존 스택으로 해결
- 새 파일은 `.tsx`/`.ts` (strict 모드, `any` 지양)
- 커밋 메시지는 한글, `feat:`/`fix:`/`refactor:` 등 타입 접두사 사용. `main` 직접 push 금지(PR 경유)

## PR 머지 워크플로 (리뷰 후 자동 머지 게이트)

새 작업 → 브랜치 → 커밋 → PR 생성 → CI 대기 → `/code-review` 실행. **CI green + 리뷰 클린이면** 확인 없이 `gh pr merge --rebase --delete-branch`로 머지한다. 게이트 미충족(CI 실패 또는 리뷰 지적)이면 자동 머지하지 말고 멈추고 보고한다. main 머지 = 프로덕션 **전체**(Functions·Firestore/Storage Rules·Hosting) 자동 배포임에 유의.

## CI·배포 러너 (GitHub 호스티드, 2026-12-07~)

- CI·PR 미리보기·배포는 모두 GitHub 호스티드 러너(`ubuntu-latest`)에서 돈다.
- 2026-11-27~12-07에 쓰던 WSL 셀프호스티드 러너(`bock-1`, `bock-2`)는 저장소 공개를 앞두고 걷어냈다. **셀프호스티드 러너를 다시 붙이지 않는다** — 공개 저장소에서는 포크 PR이 `runs-on`을 바꿔 러너 PC에서 임의 코드를 실행할 수 있다.
- `functions/.env`는 시크릿 `FUNCTIONS_ENV_FILE`에서 복원된다. **로컬 `functions/.env`를 바꾸면 시크릿도 갱신**: `Get-Content functions\.env -Raw | gh secret set FUNCTIONS_ENV_FILE`. 시크릿이 없으면 Functions 배포를 건너뛴다.
- 배포 SA `github-action-deploy@bockdoli`에 Functions·Rules 배포 권한(`roles/firebase.admin`, `roles/cloudscheduler.admin`, `roles/iam.serviceAccountUser`)이 필요하다.
- 일시적 실패(네트워크 등)는 `gh run rerun <id> --failed`.

## 상세 규칙 문서 (.agent/rules/ — 해당 작업 시 먼저 읽을 것)

| 작업 | 문서 |
|------|------|
| 코드 작성 전반 (구조·훅 목록·네이밍·패턴) | `.agent/rules/coding-conventions.md` |
| UI/컴포넌트 (색상 토큰·다크모드 매핑·레이아웃) | `.agent/rules/design-system.md` |
| TypeScript 규칙 | `.agent/rules/typescript.md` |
| `firestore.rules` / `storage.rules` 수정 | `.agent/rules/firestore-rules.md` |
| Cloud Functions (`functions/src/`) | `.agent/rules/cloud-functions.md` |
| PWA (SW·매니페스트·업데이트 프롬프트) | `.agent/rules/pwa.md` |

작업 유형별 절차 가이드는 `.agent/skills/`(add-component, add-hook, add-firestore-fn, add-cloud-function, add-unit-test, add-e2e-test, dark-mode-audit, debug-sentry, cleanup)에 있다. `/` 스킬로도 호출 가능(`.claude/skills/`가 래핑).

> ⚠️ `.agent/workflows/`는 **Windsurf 전용** 워크플로다(fnm 래핑이 일관되지 않음). Claude는 이 디렉터리를 절차로 따르지 말고 `/deploy`, `/verify`, `/verify-settlement` 스킬을 사용한다.

## 도메인 문서 (docs/)

- `manual.pdf` — 수당 계산 공식 원본 (정산 검증 기준)
- `roster.xlsx`, `pattern.xlsx` — 원본 근무표·패턴 데이터 (정산 검증 기준)
- `roster-rules.md` — 근무표 편성 규칙
- `requirements.md`, `program_blueprint.md`, `구현계획서.md` — 기획 문서
- `CHANGELOG.md`(루트), `docs/2026-07-01개선사항.md` — 2026-07 전면 개편 기록
- `docs/2026-07-10개선계획서.md` — 2026-07-10 평가 및 개선계획(과거 기록)
- `docs/운영매뉴얼.md` — 배포·예약 함수·백업(30일 보존)·기관 데이터 파기·가입 흐름

## 보류 중인 작업

- 현재 없음. Stage 7(공휴일 전후 근무 자동조정)은 2026-07-11 구현 완료 — 팀별 설정(`Team.holidayAdjust`: 기본/사용자 정의/끄기), 상세는 `CHANGELOG.md` 참조.
