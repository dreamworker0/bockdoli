# 🤝 기여 가이드 (CONTRIBUTING)

복돌이에 관심을 가져 주셔서 감사합니다. 버그 제보·제안은 [Issues](https://github.com/dreamworker0/bockdoli/issues)로, 코드 기여는 포크 후 PR로 보내 주세요.

> - **보안 취약점은 공개 이슈로 올리지 말고** `ehsheh@gmail.com`으로 알려 주세요.
> - 이슈·PR·테스트 데이터에 실제 직원 이름·근무표·기관 정보 같은 **개인정보를 넣지 마세요.**
> - 기여한 코드는 이 저장소의 라이선스([AGPL-3.0](LICENSE))로 배포됩니다.

---

## 개발 환경

### 요구사항

- **Node.js 22** (`.node-version`). **Node 24에서는 `vite build`가 Rollup 스택 오버플로로 실패**하므로 반드시 22를 쓰세요.
- 에뮬레이터 테스트를 돌리려면 **Java 21 이상**
- 화면을 실제로 띄워 보려면 본인의 Firebase 프로젝트 (Auth·Firestore·Storage·Functions·AI Logic)

### 세팅

```bash
# 1. Node 22 (fnm·nvm 등 버전 관리자 사용 권장)
fnm use 22

# 2. 의존성 설치 (프런트 + Cloud Functions)
npm ci
cd functions && npm ci && cd ..

# 3. 환경변수 — 본인 Firebase 프로젝트 값으로 채운다
cp .env.example .env
cp functions/.env.example functions/.env   # Functions를 직접 돌릴 때만

# 4. 개발 서버
npm run dev
```

- `.env`, `.env.local`, `functions/.env`는 **커밋하지 마세요.** 저장소에는 비밀값 푸시 차단이 켜져 있어, 키가 담긴 커밋은 push 단계에서 거부됩니다.
- **App Check**: `.env`에 `VITE_RECAPTCHA_SITE_KEY`를 넣으면 dev 서버는 reCAPTCHA 대신 디버그 토큰을 씁니다. `.env.local`에 `VITE_APPCHECK_DEBUG_TOKEN`(UUID)을 두고, 같은 값을 Firebase 콘솔 App Check > 앱 > 디버그 토큰 관리에 등록하세요. 사이트 키를 비워 두면 App Check는 꺼집니다.
- 단위 테스트·린트·빌드에는 Firebase 프로젝트가 필요 없습니다. CI도 포크 PR에서는 가짜 Firebase 설정으로 빌드·테스트합니다.

---

## 꼭 지켜야 할 규칙

| 규칙 | 내용 |
|------|------|
| 브라우저 대화상자 금지 | `alert()`·`confirm()`·`prompt()` 대신 `useToast` 훅, `ConfirmModal` 컴포넌트(또는 `useConfirm` 훅) |
| 다크 모드 | 인라인 색상 클래스에는 `dark:` 변형 필수. 공통 클래스(`glass-card`, `btn-*`, `badge-*`, `input-field`)는 이미 포함 |
| 기관 격리 | 모든 Firestore 쿼리에 `organizationId` 조건 필수 (멀티테넌트) |
| 의존성 | 새 npm 라이브러리를 추가하지 않습니다. 기존 스택으로 해결해 주세요 |
| TypeScript | 새 파일은 `.ts`/`.tsx`, strict 모드, `any` 지양 |

### 정산(수당 계산) 로직을 고칠 때

`src/lib/settlementCalc.ts`, `calculations.ts`, `overtimeOptimizer.ts`, `validators.ts`는 가산수당 금액에 직접 영향을 줍니다.

1. 관련 단위 테스트를 반드시 돌립니다.
2. 결과 수치를 원본 기준 자료(`docs/manual.pdf`, `docs/roster.xlsx`)와 대조합니다.
3. 결과 수치가 바뀌면 의도한 변경인지 PR에 설명하고 `CHANGELOG.md`에 기록합니다.

---

## 코드 구조와 컨벤션

자세한 규칙은 `.agent/rules/` 문서에 있습니다. 해당 영역을 고치기 전에 먼저 읽어 주세요.

| 작업 | 문서 |
|------|------|
| 코드 작성 전반 (구조·훅 목록·네이밍·패턴) | [`.agent/rules/coding-conventions.md`](.agent/rules/coding-conventions.md) |
| UI·컴포넌트 (색상 토큰·다크 모드·레이아웃) | [`.agent/rules/design-system.md`](.agent/rules/design-system.md) |
| TypeScript | [`.agent/rules/typescript.md`](.agent/rules/typescript.md) |
| `firestore.rules`·`storage.rules` | [`.agent/rules/firestore-rules.md`](.agent/rules/firestore-rules.md) |
| Cloud Functions | [`.agent/rules/cloud-functions.md`](.agent/rules/cloud-functions.md) |
| PWA (서비스 워커·매니페스트) | [`.agent/rules/pwa.md`](.agent/rules/pwa.md) |

### 요약

| 대상 | 규칙 | 예시 |
|------|------|------|
| 컴포넌트 | PascalCase `.tsx`, 함수 선언식 + `export default` | `MonthlyRosterPage.tsx` |
| 커스텀 훅 | `use` 접두사, `src/hooks/` | `useRoster.ts` |
| 유틸·로직 | camelCase `.ts`, `src/lib/` | `settlementCalc.ts` |
| Firestore 접근 | `src/lib/firestore/{컬렉션}.ts`에 함수 추가 후 `index.ts`에서 re-export | `getTeams(orgId)` |
| 공유 타입 | `src/types.ts` | |
| 이벤트 핸들러 | `handle` + 동사 | `handleSubmit` |
| 상수 | UPPER_SNAKE_CASE, 공용 상수는 `src/lib/constants.ts` | `MAX_RETRY_COUNT` |

```tsx
import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import type { Team } from '../../types';

const MAX_ITEMS = 10;

export default function TeamList() {
    // 훅 → 상태 → 파생 값 → 핸들러 → 렌더링
    const { user } = useAuth();
    const { showToast } = useToast();
    const [teams, setTeams] = useState<Team[]>([]);

    const handleSave = async () => {
        try {
            // ...
            showToast('저장되었습니다', 'success');
        } catch (err) {
            console.error('팀 저장 실패:', err);
            showToast('저장하지 못했습니다', 'error');
        }
    };

    return <div className="glass-card p-5">...</div>;
}
```

### 스타일링

- **Tailwind CSS v4** — 설정은 `src/index.css`의 `@theme`(색상 토큰)와 `@custom-variant dark`(클래스 기반 다크 모드)에 있습니다. `tailwind.config.js`는 없습니다.

### Cloud Functions

- `functions/src/*.ts`(TypeScript)에 작성하고 `functions/src/index.ts`에서 export해 등록합니다.
- 리전은 서울(`asia-northeast3`)이며 전역 옵션은 `functions/src/globalOptions.ts`에 있습니다.
- 컴파일 확인: `cd functions && npm run build`
- 직접 배포하지 마세요. `main`에 머지되면 GitHub Actions가 자동으로 배포합니다.

---

## 테스트

| 종류 | 명령 | 위치 |
|------|------|------|
| 단위 (Vitest) | `npm test` (감시 모드: `npm run test:watch`) | `src/__tests__/` — `*.test.ts(x)` |
| 에뮬레이터 (보안 규칙·Functions) | `npm run test:emulator` (Java 21 필요) | `functions/test/` |
| E2E (Playwright) | `npm run test:e2e` (dev 서버를 자동으로 띄움) | `e2e/` — `*.spec.ts` |

보안 규칙(`firestore.rules`·`storage.rules`)이나 Functions를 고쳤다면 에뮬레이터 테스트에 해당 시나리오를 추가해 주세요.

---

## 브랜치·커밋·PR

### 브랜치

| 브랜치 | 용도 |
|--------|------|
| `main` | 프로덕션. **머지되면 Functions·보안 규칙·Hosting이 자동 배포됩니다** |
| `feat/*` | 새 기능 |
| `fix/*` | 버그 수정 |
| `docs/*` | 문서 |
| `chore/*`·`refactor/*` | 설정·정리 |

### 커밋 메시지

한글로 쓰고 타입 접두사를 붙입니다.

```
<타입>: <간결한 설명>

feat: 근무표 인쇄에 팀명 표시
fix: 야간근로 자정 넘김 계산 오류 수정
docs: README 환경변수 설명 보강
refactor: 정산 계산 함수 분리
test: 휴일근로 경계값 테스트 추가
chore: 의존성 업데이트
```

### PR 보내기 전에

```bash
npm run lint
npm run typecheck
npm test
npm run build      # 번들 크기 예산 검사 포함
```

- `main`은 보호돼 있어 **PR로만** 반영되고, CI(`ci` 체크) 통과가 필요합니다.
- CI는 린트·타입체크·빌드·단위·에뮬레이터·E2E 테스트와 보안 감사(Critical 취약점)를 실행합니다.
- 외부 기여자의 PR은 관리자가 승인한 뒤에 CI가 실행됩니다.
- PR 제목은 커밋 메시지 규칙과 같게 쓰고, 화면이 바뀌었다면 라이트·다크 모드 스크린샷을 붙여 주세요.
