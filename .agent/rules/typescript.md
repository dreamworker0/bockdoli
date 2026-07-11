---
description: TypeScript 코딩 규칙. .tsx/.ts 파일을 작성하거나 수정할 때 참고한다.
---

# 📘 TypeScript 규칙

이 프로젝트는 TypeScript **strict 모드 전환이 완료**되었다(`tsconfig.json`의 `strict: true`, 2026-07). 모든 소스가 `.tsx`/`.ts`이며, 새 파일도 반드시 동일하게 작성한다.

---

## 1. 파일 확장자

| 대상 | 확장자 |
|------|--------|
| React 컴포넌트 | `.tsx` |
| 커스텀 훅 (JSX 포함) | `.tsx` |
| 커스텀 훅 (JSX 없음) | `.ts` |
| 유틸리티/서비스 | `.ts` |
| 타입 정의 | `.ts` |
| 테스트 (React) | `.test.tsx` |
| 테스트 (순수 함수) | `.test.ts` |
| Cloud Functions | `.ts` (`functions/src/` — 소스는 `import`/`export` 문법, `tsc`가 CommonJS로 `lib/`에 컴파일. 상세는 `cloud-functions.md`) |

---

## 2. 타입 정의 위치

- **공유 타입**: `src/types.ts`에 정의 (여러 파일에서 사용하는 인터페이스)
- **로컬 타입**: 해당 파일 내부에 정의 (한 파일에서만 사용하는 타입)
- **Firestore 모듈 타입**: 해당 모듈 파일에 정의 후 `index.ts`에서 re-export

```typescript
// ✅ 공유 타입 — src/types.ts
export interface Employee { ... }

// ✅ 로컬 타입 — 컴포넌트 파일 상단
interface FormState { ... }

// ✅ 모듈 타입 — lib/firestore/holidays.ts
export interface Holiday { ... }
// index.ts에서: export type { Holiday } from './holidays';
```

---

## 3. 타입 사용 규칙

### 3.1 `any` 지양

```typescript
// ❌ 지양
const data: any = fetchData();

// ✅ 권장 — unknown + 타입 가드
const data: unknown = fetchData();
if (isEmployee(data)) { ... }

// ✅ 허용 — Firestore 유연한 데이터 (index signature)
interface UserData {
    id: string;
    name: string;
    [key: string]: unknown;  // 추가 필드 허용
}
```

> ⚠️ 기존 코드의 `[key: string]: unknown` 패턴은 Firestore 문서의 유연한 구조를 반영한 것이므로 허용한다.

### 3.2 `interface` vs `type`

```typescript
// ✅ 객체 형태는 interface 사용
export interface ShiftType {
    id: string;
    code: string;
    name: string;
}

// ✅ 유니온/리터럴은 type 사용
export type UserRole = 'superAdmin' | 'admin' | 'employee';
export type RequestStatus = 'pending' | 'approved' | 'rejected';
```

### 3.3 함수 타입

```typescript
// ✅ 파라미터와 리턴 타입 명시 (public 함수)
export async function getTeams(orgId: string): Promise<Team[]> { ... }

// ✅ 콜백 타입 명시
export function subscribeTeams(orgId: string, callback: (teams: Team[]) => void) { ... }

// 허용 — 내부 헬퍼 함수는 추론에 의존 가능
const formatDate = (date: Date) => date.toISOString();
```

---

## 4. import 규칙

```typescript
// ✅ 타입 전용 import는 `import type` 사용
import type { User as FirebaseUser } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';
import type { Employee, Team } from '../../types';

// ✅ 값과 타입을 동시에 import할 때
import { doc, getDoc } from 'firebase/firestore';
import type { DocumentReference } from 'firebase/firestore';
```

---

## 5. React 컴포넌트 타입

```tsx
// ✅ Props 인터페이스 정의
interface MyComponentProps {
    title: string;
    count?: number;  // optional
    onClose: () => void;
    children?: React.ReactNode;
}

export default function MyComponent({ title, count = 0, onClose, children }: MyComponentProps) {
    return <div>{title} ({count})</div>;
}
```

### 이벤트 핸들러 타입

```tsx
// ✅ 인라인에서는 추론에 의존
<input onChange={(e) => setValue(e.target.value)} />

// ✅ 별도 함수로 분리할 때는 타입 명시
const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setValue(e.target.value);
};
```

---

## 6. strict 유지 규칙

- `.js`/`.jsx` 파일을 **재도입하지 않는다** (2026-07 strict 전환으로 소스에서 전부 제거됨)
- strict 오류를 `any`, `@ts-ignore`, `as unknown as` 등으로 우회하지 않는다 — 타입을 좁히거나 타입 가드를 작성한다
- `tsconfig.json`의 `strict: true`를 완화하는 옵션 변경 금지
