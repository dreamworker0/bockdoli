---
name: add-firestore-fn
description: src/lib/firestore/ 디렉터리에 새 Firestore 함수를 추가하고 컴포넌트에서 사용하는 패턴 가이드
---

# Firestore 함수 추가 스킬

## firestore/ 디렉터리 구조

`src/lib/firestore/`는 **컬렉션별 모듈**로 분리되어 있으며, `index.ts`에서 통합 re-export한다.

```
src/lib/firestore/
├── index.ts           ← 통합 re-export (기존 import 경로 호환)
├── users.ts           ← 사용자 (getUser, createUser, leaveOrganization, updateUser)
├── organizations.ts   ← 기관 (CRUD, 승인/거절, 초대코드)
├── teams.ts           ← 팀 (CRUD, subscribe)
├── employees.ts       ← 직원 (CRUD, 팀 배정, 계정 연결)
├── shiftTypes.ts      ← 근무종류 (CRUD, 기본값 초기화)
├── patterns.ts        ← 근무패턴 (CRUD, 활성 패턴 조회)
├── rosters.ts         ← 근무표 (조회, 저장, 셀 업데이트)
├── rosterHistory.ts   ← 근무표 수정 이력
├── holidays.ts        ← 공휴일 (캐시, 커스텀 휴일)
├── notifications.ts   ← 알림 (CRUD, subscribe)
├── feedbacks.ts       ← 피드백 (CRUD, subscribe)
├── requests.ts        ← 직원 요청 (생성, 상태 변경, subscribe)
├── orgSettings.ts     ← 기관 설정 (조회, 저장)
├── sharedLinks.ts     ← 공유 링크 (생성, 조회, 삭제)
└── superAdmin.ts      ← 슈퍼관리자 관리
```

## 새 함수 추가 절차

### 1. 기존 모듈에 함수 추가

해당 컬렉션의 모듈 파일(예: `teams.ts`)에 함수를 추가합니다:

```typescript
import { db } from '../firebase';
import { doc, getDoc, collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, orderBy, serverTimestamp, onSnapshot } from 'firebase/firestore';
import type { Team } from '../../types';

// 데이터 조회 (단건)
export async function getTeam(teamId: string): Promise<Team | null> {
    const snap = await getDoc(doc(db, 'teams', teamId));
    return snap.exists() ? { id: snap.id, ...snap.data() } as Team : null;
}

// 데이터 조회 (목록, 필터 포함)
export async function getTeams(orgId: string): Promise<Team[]> {
    const q = query(
        collection(db, 'teams'),
        where('organizationId', '==', orgId),
        orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }) as Team);
}
```

### 2. index.ts에 re-export 추가

`index.ts`에서 새 함수를 re-export합니다:

```typescript
// 기존 섹션에 추가하거나 새 섹션 생성
export {
    getTeam,
    getTeams,
    createTeam,
} from './teams';
```

> ⚠️ `index.ts`에서 re-export하지 않으면 기존 `import { ... } from '../lib/firestore'` 경로에서 접근 불가.

### 3. 새 컬렉션 모듈 생성

새 Firestore 컬렉션이 필요한 경우:

```typescript
// src/lib/firestore/newCollection.ts
import { db } from '../firebase';
import { doc, getDoc, collection, query, where, getDocs, addDoc, updateDoc, deleteDoc, orderBy, serverTimestamp, onSnapshot } from 'firebase/firestore';

// 데이터 생성
export async function createItem(data: { organizationId: string; [key: string]: unknown }) {
    const docRef = await addDoc(collection(db, 'newCollection'), {
        ...data,
        createdAt: serverTimestamp(),
    });
    return docRef.id;
}

// 데이터 수정
export async function updateItem(itemId: string, data: Record<string, unknown>) {
    await updateDoc(doc(db, 'newCollection', itemId), data);
}

// 데이터 삭제
export async function deleteItem(itemId: string) {
    await deleteDoc(doc(db, 'newCollection', itemId));
}
```

그 후 `index.ts`에 새 섹션 추가:

```typescript
// 새 컬렉션 (NewCollection)
export {
    createItem,
    updateItem,
    deleteItem,
} from './newCollection';
```

### 4. 실시간 구독 함수

```typescript
export function subscribeItems(orgId: string, callback: (items: Item[]) => void) {
    const q = query(
        collection(db, 'newCollection'),
        where('organizationId', '==', orgId),
        orderBy('createdAt', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
        const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as Item);
        callback(items);
    });
}
```

### 5. Cloud Function onCall 호출 함수

```typescript
import { functions } from '../firebase';
import { httpsCallable } from 'firebase/functions';

export async function callMyFunction(data: Record<string, unknown>) {
    const fn = httpsCallable(functions, 'myFunction');
    const result = await fn(data);
    return result.data;
}
```

## 컴포넌트에서 사용

```tsx
import { getItems, createItem } from '../../lib/firestore';

// useEffect에서 조회
useEffect(() => {
    const load = async () => {
        const items = await getItems(userData.organizationId);
        setItems(items);
    };
    load();
}, [userData]);

// 이벤트 핸들러에서 생성
const handleCreate = async () => {
    await createItem({ ...formData, organizationId: userData.organizationId });
};
```

## 주의사항

1. **TypeScript 사용**: 모든 새 함수는 `.ts`로 작성하고 타입을 명시한다
2. **import 확인**: `firebase.ts`에서 `db`, `functions` 등이 export되어 있는지 확인
3. **타입 정의**: 공유 타입이 필요하면 `src/types.ts`에 추가
4. **섹션 주석**: `index.ts`에서 새 컬렉션은 `// 컬렉션명 (한글)` 주석으로 구분
5. **organizationId 필수**: 대부분의 쿼리에 `organizationId` 필터 포함 (멀티테넌트 구조)
6. **Firestore 인덱스**: 복합 쿼리 사용 시 `firestore.indexes.json`에 인덱스 추가 필요
7. **보안 규칙**: 새 컬렉션은 `firestore.rules`에 규칙 추가 필요 (`firestore-rules.md` 참고)
