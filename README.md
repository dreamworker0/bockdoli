# 복돌이

사회복지시설 교대근무 스케줄 관리 시스템. Firebase 기반으로 인증, 역할 기반 접근 제어, 기관 신청/승인, AI 근무패턴 생성 기능을 제공합니다.

## ✨ 주요 기능

| 기능 | 설명 |
|------|------|
| **Firebase 인증** | Google 로그인, 인앱 브라우저 감지 |
| **역할 관리** | 수퍼관리자 / 기관관리자 / 직원 3단계 |
| **기관 시스템** | 기관 신청 → 승인/거절, 초대코드, 멤버 관리 |
| **피드백** | 사용자 의견 수집 및 관리 |
| **푸시 알림** | FCM 기반 웹 푸시 알림 |
| **에러 모니터링** | Sentry 연동 |
| **PWA** | 오프라인 지원, 설치 프롬프트, 서비스 워커 |
| **다크 모드** | 시스템 설정 연동 |
| **Excel 내보내기** | 데이터 엑셀 다운로드 |

## 🚀 빠른 시작

### 1. 프로젝트 복사

```bash
# 복사
cp -r 복돌이 새프로젝트
cd 새프로젝트

# Git 초기화
rm -rf .git
git init
```

### 2. 환경변수 설정

`.env.example`을 참고하여 `.env` 파일을 작성합니다:

```bash
cp .env.example .env
# .env 파일 편집 → Firebase 콘솔에서 키 복사
```

### 3. Firebase 프로젝트 연결

```bash
# .firebaserc 파일에 프로젝트 ID 입력
{
  "projects": {
    "default": "your-firebase-project-id"
  }
}
```

### 4. 실행

```bash
npm install
npm run dev
```

## 📁 프로젝트 구조

```
src/
├── components/
│   ├── auth/          # 로그인, 기관신청, 초대코드
│   ├── admin/         # 기관관리자 레이아웃/대시보드
│   ├── employee/      # 직원 레이아웃/대시보드
│   ├── superAdmin/    # 수퍼관리자 (기관관리, 피드백)
│   └── common/        # 공통 UI (알림, 피드백폼, 에러바운더리)
├── hooks/             # 커스텀 훅 (useAuth, useToast 등)
├── lib/               # 유틸리티 (firebase, firestore, auth, sentry)
│   └── firestore/     # Firestore CRUD 함수
├── types.ts           # 핵심 타입 정의
└── main.tsx           # 앱 진입점
functions/             # Cloud Functions (알림, 백업 등)
public/                # 정적 파일 (아이콘, manifest)
scripts/               # 빌드 스크립트
```

## 🛠️ 스크립트

| 명령어 | 설명 |
|--------|------|
| `npm run dev` | 개발 서버 실행 |
| `npm run build` | 프로덕션 빌드 |
| `npm run preview` | 빌드 결과 미리보기 |
| `npm run lint` | ESLint 실행 |
| `npm run typecheck` | TypeScript 타입 체크 |
| `npm run test` | Vitest 단위 테스트 |
| `npm run test:e2e` | Playwright E2E 테스트 |

## 🔧 기술 스택

- **프레임워크**: React 19 + TypeScript + Vite 7
- **스타일링**: Tailwind CSS 3
- **인증/DB**: Firebase (Auth, Firestore, Storage, Functions, Messaging)
- **에러 모니터링**: Sentry
- **이메일**: EmailJS
- **테스트**: Vitest + Playwright
- **린트**: ESLint + typescript-eslint

## 📝 새 프로젝트 커스터마이징

1. `public/manifest.json` — 앱 이름, 설명 변경
2. `index.html` — 타이틀, 메타 태그 변경
3. `src/components/auth/LoginPage.tsx` — 로고, 슬로건 변경
4. `public/icons/` — 앱 아이콘 교체 (`icon-512.svg` 수정 후 `node scripts/generate-icons.js`)
5. `package.json` — `name` 필드 변경

## ⚠️ 참고사항

- `tsconfig.json`의 `strict`가 `false`로 설정되어 있습니다. 새 코드 작성 시 `true`로 변경을 권장합니다.
- `npm run typecheck`을 실행하면 일부 타입 에러가 있을 수 있습니다. 이는 빌드에 영향을 주지 않으며, 점진적으로 수정하면 됩니다.
- Cloud Functions(`functions/`)는 JavaScript로 유지되어 있습니다.
