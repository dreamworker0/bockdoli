# 복돌이

사회복지시설 교대근무 스케줄 관리 시스템. 근무패턴 기반 월간 근무표 자동생성, AI 근무패턴 설계, 근로기준법 검증, 가산수당(연장·야간·휴일) 정산, 법정 서식 출력을 제공합니다.

엑셀 기반 원조 복돌이(2022)를 Firebase 기반 멀티테넌트 웹앱으로 재구축한 프로젝트입니다. 도메인 규칙과 정산 공식의 원전은 [docs/](docs/) 폴더를 참고하세요 (`manual.pdf`, `roster-rules.md`, `roster_manual.md`).

## 🌐 공개 저장소 안내

이 저장소는 복돌이 서비스의 전체 소스 코드를 [AGPL-3.0](#-라이선스)으로 공개합니다.

### 서비스를 쓰려면

설치할 필요 없이 **<https://bockdoli.web.app>** 에서 바로 쓸 수 있습니다. 기관 관리자가 기관 가입을 신청하고 승인되면, 직원은 초대코드로 합류합니다.

### 문의·버그 제보

- 버그와 기능 제안은 [Issues](https://github.com/dreamworker0/bockdoli/issues)에 남겨 주세요.
- **보안 취약점은 공개 이슈로 올리지 마세요.** `ehsheh@gmail.com`으로 메일 주시면 확인 후 조치하겠습니다.
- 이슈에 실제 직원 이름·근무표·기관 정보 같은 개인정보를 올리지 마세요.

### 기여하려면

[CONTRIBUTING.md](CONTRIBUTING.md)를 참고해 포크한 뒤 PR을 보내 주세요.

- `main`은 보호돼 있어 PR로만 반영되고, CI(`ci` 체크) 통과가 필요합니다.
- 외부 기여자의 PR은 관리자가 승인한 뒤에 CI가 실행됩니다.
- 포크 PR에는 저장소 시크릿이 전달되지 않으므로 PR 미리보기 배포는 건너뜁니다. CI는 가짜 Firebase 설정으로 빌드·테스트합니다.

### 직접 운영하려면

자기 Firebase 프로젝트로 별도 인스턴스를 운영할 수 있습니다. 다만 다음 값이 이 서비스 기준으로 고정돼 있으니 바꿔야 합니다.

| 항목 | 위치 |
|------|------|
| Firebase 프로젝트 ID (`bockdoli`) | `.firebaserc`, `.github/workflows/deploy.yml`, `.github/workflows/preview.yml` |
| 시스템 관리자 이메일 | `firestore.rules`, `storage.rules`, `src/hooks/useAuth.tsx`, `functions/src/purgeOrganization.ts`, `firebase.json` |
| 서비스 주소 (`bockdoli.web.app`) | `index.html`, `functions/src/` (`alimtalk.ts`, `orgApprovalEmail.ts`, `notifyNewApplication.ts`, `sendNotification.ts`) |
| 환경변수 | `.env.example`, `functions/.env.example` 참고 (GitHub Actions 배포 시 같은 값을 저장소 시크릿으로 등록) |

> AGPL-3.0에 따라, 수정한 버전으로 서비스를 운영하면 그 서비스 이용자에게 수정한 소스 코드를 공개해야 합니다.

## ✨ 주요 기능

| 기능 | 설명 |
|------|------|
| **월간 근무표 자동생성** | 근무패턴(공통형/개별형) MOD 순환 방식, 공휴일 자동 조정, 주기 단위 일괄 생성 |
| **AI 패턴 생성** | 자연어 요청 → Gemini(Firebase AI Logic)로 최적 근무패턴 생성, 규칙 검증 피드백 루프 |
| **근로기준법 검증** | 주 52시간·연장 12시간·11시간 휴식 등 12개 규칙, 법정/권장/정보 3단계 경고 |
| **가산수당 정산** | 연장·야간·휴일근로시간 및 지급대상 시수(S1/S2/S3) 자동 계산, 일별 시간 가감 |
| **연장근무 최적화** | 목표 S1 달성을 위한 연장근무 배치 추천 (분산/집중 전략) |
| **통합 근무표** | 여러 팀 근무표 통합 뷰 (가로/세로/달력/수당) |
| **서식 출력** | 시간외근무명령서, 연장근로대장 등 인쇄·Excel 출력 |
| **직원 요청 워크플로** | 연장근로·근무변경 요청 → 승인 → 근무표 자동 반영, 동료 교대 승인 |
| **역할 관리** | 수퍼관리자 / 기관관리자 / 직원 3단계, 기관 신청→승인, 초대코드 |
| **공유 링크** | 비로그인 열람용 근무표 공유 (`/shared/:token`) |
| **푸시 알림** | FCM 웹 푸시 (근무표 변경, 요청 처리) |
| **PWA** | 오프라인 지원, 설치 프롬프트, 다크 모드, PIN 잠금 |

## 🚀 시작하기

### 요구사항

- **Node 24.x** (`.node-version` 참조 — CI·배포·Cloud Functions 런타임과 같은 버전)
- Firebase 프로젝트: Auth(Google), Firestore, Storage, Functions, AI Logic 활성화

### 설정

```bash
cp .env.example .env        # Firebase 콘솔에서 키 복사
# .firebaserc 에 프로젝트 ID 설정
npm install
npm run dev
```

## 🛠️ 스크립트

| 명령어 | 설명 |
|--------|------|
| `npm run dev` | 개발 서버 |
| `npm run build` | 프로덕션 빌드 (prebuild: SW 설정 생성, postbuild: 번들 크기 점검) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` / `test:watch` | Vitest 단위 테스트 |
| `npm run test:emulator` | 에뮬레이터 통합 테스트 — 보안 규칙·Cloud Functions (Java 21 필요, `functions/`에서는 `npm test`) |
| `npm run test:e2e` | Playwright E2E |
| `npm run screenshots` | PWA 스크린샷 생성 |

## 📁 구조

```
src/
├── components/
│   ├── admin/         # 기관관리자: 팀/직원/근무표/패턴/정산/서식
│   ├── employee/      # 직원: 내 근무표, 요청, 월간 요약 (모바일 우선)
│   ├── superAdmin/    # 수퍼관리자: 기관 승인, 피드백, AI 모델 비교
│   ├── auth/          # 로그인, 기관신청, 초대코드
│   ├── common/        # 공통 UI (알림, PIN, PWA 프롬프트 등)
│   └── shared/        # 비로그인 공유 근무표 뷰
├── hooks/             # useAuth, useRoster, usePatterns 등 20개
├── lib/
│   ├── firestore/     # 컬렉션별 CRUD 모듈 (16개)
│   ├── rosterGenerator.ts    # 패턴 → 월간 근무표 (MOD 순환)
│   ├── settlementCalc.ts     # 가산수당 정산 (S1/S2/S3)
│   ├── validators.ts         # 근로기준법 12규칙 검증
│   ├── overtimeOptimizer.ts  # 연장근무 배치 추천
│   ├── aiPatternGenerator.ts # Gemini 패턴 생성
│   └── patternCycleAnalysis.ts
├── data/patterns.json # 사전 정의 패턴 템플릿 (docs/pattern.xlsx에서 생성, 473KB)
└── types.ts           # 도메인 타입
functions/src/         # Cloud Functions: 공휴일 동기화, 요청 승인 반영,
                       # FCM 알림, 백업, 기관 자동 정리, 서류 AI 분석
docs/                  # 도메인 원전: 엑셀 원본, 매뉴얼 PDF, 규칙/기획 문서
```

## 🧪 테스트 · CI

- 단위: `src/__tests__/` — 정산·검증·생성 등 도메인 로직 중심 (Vitest)
- 에뮬레이터: `functions/test/` — Firestore·Storage 보안 규칙 권한 매트릭스, 기관 영구 삭제·요청 승인 반영·Callable 검증 (Firebase 에뮬레이터)
- E2E: `e2e/` — 로그인, 내비게이션, 접근성, 반응형 등 7개 spec (Playwright)
- CI: `.github/workflows/ci.yml` — PR마다 lint·typecheck·빌드(번들 예산 초과 시 실패)·단위·에뮬레이터·E2E·보안 감사 (Node 24)

## 🚢 배포

`main`에 머지하면 `.github/workflows/deploy.yml`이 Functions·Firestore/Storage 규칙·Hosting을 배포합니다(PR 미리보기는 `preview.yml`). 운영 절차·예약 작업·백업은 [`docs/운영매뉴얼.md`](docs/운영매뉴얼.md)를 참고하세요.

## 🔧 기술 스택

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · Firebase (Auth/Firestore/Storage/Functions/Messaging/AI Logic) · Sentry · Vitest · Playwright

## 📄 라이선스

Copyright (C) 2026 김종원

이 저장소의 소스 코드는 [GNU Affero General Public License v3.0](LICENSE)(AGPL-3.0-only)으로 배포합니다. 누구나 사용·수정·재배포할 수 있습니다. 다만 수정한 버전을 배포하거나 **네트워크 서비스로 운영하면 그 서비스 이용자에게 수정한 소스 코드를 같은 라이선스로 공개해야 합니다.**

### 제외 대상: 원조 복돌이 자료

다음 파일은 한덕연 님이 만든 원조 복돌이(엑셀, 2022)의 자료로, 이 저장소의 라이선스가 적용되지 않으며 권리는 원저작자에게 있습니다. 원조 복돌이 설명서는 "조건 없이 무제한 무료로 공유"한다고 밝히고 있으며, 정산 공식과 근무패턴 검증의 기준 자료로 함께 싣습니다.

- `docs/manual.pdf` — 복돌이 설명서
- `docs/roster.xlsx` — 원조 복돌이 근무표
- `docs/pattern.xlsx` — 근무패턴 모음 (`src/data/patterns.json`은 이 파일에서 생성한 데이터입니다)
