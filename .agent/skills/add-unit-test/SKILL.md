---
name: add-unit-test
description: Vitest 단위 테스트를 추가하는 패턴 가이드
---

# 단위 테스트 추가 스킬

## 테스트 환경

- **프레임워크**: Vitest
- **DOM**: jsdom
- **React 테스트**: `@testing-library/react` + `@testing-library/jest-dom`
- **설정 파일**: `vitest.config.js`
- **셋업**: `src/__tests__/setup.ts`

## 디렉터리 구조

```
src/__tests__/
├── setup.ts            ← 전역 셋업 (@testing-library/jest-dom import)
├── hooks/              ← 훅 테스트
│   ├── useToast.test.tsx
│   ├── useRetry.test.ts
│   └── useConfirm.test.tsx
└── lib/                ← 유틸리티/로직 테스트
    ├── constants.test.ts
    ├── calculations.test.ts
    ├── validators.test.ts
    ├── settlementCalc.test.ts
    ├── overtimeOptimizer.test.ts
    ├── patternTemplates.test.ts
    └── rosterGenerator.test.ts
```

## 테스트 추가 절차

### 1. 순수 함수 테스트 (lib/)

```typescript
// src/__tests__/lib/myUtil.test.ts
import { describe, it, expect } from 'vitest';
import { myFunction } from '../../lib/myUtil';

describe('myFunction', () => {
    it('정상 케이스를 처리한다', () => {
        const result = myFunction(input);
        expect(result).toBe(expected);
    });

    it('엣지 케이스를 처리한다', () => {
        expect(myFunction(null)).toBeNull();
    });
});
```

### 2. 훅 테스트 (hooks/)

```tsx
// src/__tests__/hooks/useMyHook.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useMyHook from '../../hooks/useMyHook';

// Firestore mock (필요 시)
vi.mock('../../lib/firestore', () => ({
    getData: vi.fn().mockResolvedValue([]),
}));

// useAuth mock (거의 항상 필요)
vi.mock('../../hooks/useAuth', () => ({
    useAuth: () => ({
        user: { uid: 'test-uid' },
        userData: { organizationId: 'test-org', role: 'admin' },
    }),
}));

describe('useMyHook', () => {
    it('초기 상태를 올바르게 반환한다', () => {
        const { result } = renderHook(() => useMyHook());
        expect(result.current.loading).toBe(true);
    });

    it('데이터 로드 후 loading이 false가 된다', async () => {
        const { result } = renderHook(() => useMyHook());
        await vi.waitFor(() => {
            expect(result.current.loading).toBe(false);
        });
    });
});
```

### 3. 컴포넌트 테스트 (드물게 필요 시)

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MyComponent from '../../components/common/MyComponent';

// Provider가 필요한 경우 래퍼 사용
const wrapper = ({ children }: { children: React.ReactNode }) => (
    <AuthProvider>{children}</AuthProvider>
);

describe('MyComponent', () => {
    it('제목을 렌더링한다', () => {
        render(<MyComponent title="테스트" />);
        expect(screen.getByText('테스트')).toBeInTheDocument();
    });
});
```

## Mock 패턴

### Firebase/Firestore Mock

```typescript
vi.mock('../../lib/firebase', () => ({
    db: {},
    auth: {},
    functions: {},
}));

vi.mock('firebase/firestore', () => ({
    doc: vi.fn(),
    getDoc: vi.fn(),
    collection: vi.fn(),
    query: vi.fn(),
    where: vi.fn(),
    getDocs: vi.fn(),
    serverTimestamp: vi.fn(() => new Date()),
}));
```

### useAuth Mock

```typescript
vi.mock('../../hooks/useAuth', () => ({
    useAuth: () => ({
        user: { uid: 'test-uid', email: 'test@test.com' },
        userData: {
            id: 'test-uid',
            email: 'test@test.com',
            name: '테스트',
            role: 'admin',
            organizationId: 'org-123',
        },
        loading: false,
        isSuperAdmin: false,
    }),
}));
```

## 실행

```bash
npm run test          # 전체 실행 (1회)
npm run test:watch    # 감시 모드
```

## 주의사항

1. **테스트 파일 위치**: `src/__tests__/` 하위에 원본 구조를 미러링
2. **네이밍**: `*.test.ts` (순수 함수) 또는 `*.test.tsx` (React 훅/컴포넌트)
3. **Mock 최소화**: 순수 함수 테스트는 mock 없이 작성, 훅은 외부 의존성만 mock
4. **한글 설명**: `describe`/`it` 설명은 한글로 작성
5. **Firestore 직접 호출 금지**: 테스트에서 실제 Firestore에 접근하지 않는다
