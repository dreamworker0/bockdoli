---
name: add-hook
description: 프로젝트 컨벤션에 맞게 새 커스텀 훅을 추가하는 가이드
---

# 커스텀 훅 추가 스킬

## 기존 훅 현황

새 훅을 만들기 전에 **기존 훅과 역할이 겹치지 않는지** 반드시 확인한다.

| 훅 | 역할 | 위치 |
|---|---|---|
| `useAuth` | 인증 상태 + 사용자 정보 (전역 Context) | `hooks/useAuth.tsx` |
| `useToast` | 토스트 알림 표시 (전역 Context) | `hooks/useToast.tsx` |
| `useConfirm` | 확인 다이얼로그 (전역 Context) | `hooks/useConfirm.tsx` |
| `useBackButton` | 모바일 뒤로가기 처리 | `hooks/useBackButton.ts` |
| `useForceLightMode` | 랜딩/인증 페이지 강제 라이트 모드 | `hooks/useForceLightMode.ts` |
| `useOrientationLock` | 화면 방향 고정 | `hooks/useOrientationLock.ts` |
| `useNotification` | 알림 구독·표시 | `hooks/useNotification.ts` |
| `useRetry` | 재시도 로직 | `hooks/useRetry.ts` |
| `useDashboardStats` | 대시보드 통계 데이터 | `hooks/useDashboardStats.ts` |
| `useEmployeeManager` | 직원 관리 CRUD | `hooks/useEmployeeManager.ts` |
| `useTeams` | 팀 관리 | `hooks/useTeams.ts` |
| `useTeamCardStats` | 팀 카드 통계 | `hooks/useTeamCardStats.ts` |
| `useShiftTypes` | 근무종류 관리 | `hooks/useShiftTypes.ts` |
| `usePatterns` | 근무패턴 관리 | `hooks/usePatterns.ts` |
| `useRoster` | 근무표 관리 | `hooks/useRoster.ts` |
| `useRequests` | 직원 요청 관리 | `hooks/useRequests.ts` |
| `useHolidays` | 공휴일 관리 | `hooks/useHolidays.ts` |
| `useOrgSettings` | 기관 설정 관리 | `hooks/useOrgSettings.ts` |
| `useOrgApplication` | 기관 신청 관리 | `hooks/useOrgApplication.ts` |

## 훅 생성 규칙

### 네이밍

- 파일명: `use` + PascalCase + `.js` (예: `useNewFeature.js`)
- Context 기반 훅만 `.jsx` (JSX 문법이 필요한 경우)
- 함수명: `use` + PascalCase (예: `export default function useNewFeature()`)

### 파일 구조 템플릿

```js
import { useState, useEffect, useMemo } from 'react';
import { useAuth } from './useAuth';
import { getData, createData } from '../lib/firestore';

/**
 * useNewFeature — 기능 설명 (한국어)
 * 사용 컴포넌트: ComponentName
 */
export default function useNewFeature() {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;

    // 1. 상태 선언
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);

    // 2. 데이터 로드
    useEffect(() => {
        if (!orgId) return;
        const load = async () => {
            try {
                const data = await getData(orgId);
                setItems(data);
            } catch (err) {
                console.error('데이터 로드 실패:', err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [orgId]);

    // 3. 파생 상태 (useMemo)
    const computed = useMemo(() => {
        // 계산 로직
        return items.length;
    }, [items]);

    // 4. 이벤트 핸들러
    const handleCreate = async (data) => {
        await createData({ ...data, organizationId: orgId });
        // 목록 새로고침 또는 상태 업데이트
    };

    // 5. 리턴 (컴포넌트에서 사용할 값들)
    return {
        items,
        loading,
        computed,
        handleCreate,
    };
}
```

### 구조 패턴 분류

| 패턴 | 설명 | 예시 |
|------|------|------|
| **데이터 훅** | Firestore 데이터 조회·가공 | `useTodayDashboard`, `useAnalytics` |
| **폼 훅** | 폼 상태·유효성검사·제출 로직 | `useDriveLogForm` |
| **CRUD 훅** | 목록 조회 + 생성·수정·삭제 핸들러 | `useVehicleManager`, `useEmployeeManager` |
| **Context 훅** | 전역 상태 제공 (Provider 필요) | `useAuth`, `useToast` |

## 컴포넌트에서 사용

```jsx
import useNewFeature from '../../hooks/useNewFeature';

export default function NewComponent() {
    const { items, loading, handleCreate } = useNewFeature();

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 spinner" />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* items 렌더링 */}
        </div>
    );
}
```

## 주의사항

1. **모든 Firestore 호출은 `lib/firestore.js` 경유**: 훅에서 직접 `getDoc()` 등을 호출하지 않는다
2. **organizationId 필수**: 대부분의 데이터는 기관 격리 (`useAuth`에서 가져온 orgId 사용)
3. **cleanup 필수**: `onSnapshot` 사용 시 `useEffect` return에 unsubscribe
4. **loading 상태 필수**: 비동기 데이터는 반드시 loading 상태를 반환
5. **에러 처리**: `console.error('한글 설명:', err)` 형식, UI 알림은 `useToast` 사용

## 검증

```bash
npm run build  # 빌드 에러 없는지 확인
npm run lint   # ESLint 통과 확인
```
