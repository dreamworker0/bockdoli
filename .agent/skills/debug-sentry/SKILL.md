---
name: debug-sentry
description: Sentry 에러를 분석하고 원인을 파악하여 수정하는 디버깅 절차 가이드
---

# Sentry 에러 디버깅 스킬

## Sentry 설정 현황

- **SDK**: `@sentry/react` v10+
- **초기화 파일**: `src/lib/sentry.ts`
- **DSN / 프로젝트**: `.env`의 `VITE_SENTRY_DSN`

## 디버깅 절차

### 1. 에러 정보 수집

사용자가 Sentry 에러를 보고하면 다음 정보를 확인한다:

- **에러 타입**: `TypeError`, `FirebaseError`, `ChunkLoadError` 등
- **에러 메시지**: 전체 메시지 텍스트
- **스택 트레이스**: 소스 파일과 라인 번호
- **브라우저/환경**: 특히 인앱 브라우저(KakaoTalk, Instagram 등) 여부
- **발생 빈도**: 단발 vs 반복

### 2. 에러 유형별 대응

#### 2.1 FirebaseError

```
FirebaseError: Missing or insufficient permissions
```

- **원인**: Firestore 보안 규칙이 해당 접근을 차단
- **확인**: `firestore.rules`에서 해당 컬렉션 규칙 확인
- **코드 확인**: 해당 쿼리가 `organizationId` 조건을 포함하는지 확인
- **수정**: `firestore-rules.md` 참고하여 규칙 수정

#### 2.2 ChunkLoadError / LazyLoadError

```
Loading chunk X failed
Failed to fetch dynamically imported module
```

- **원인**: 배포 후 이전 버전의 청크 URL에 접근 시도
- **대응**: `lazyWithRetry.ts`에서 자동 리로드 처리 확인
- **수정 필요 시**: `lazyWithRetry` 래퍼로 감싸지 않은 lazy import 찾기

```bash
# lazy import 중 lazyWithRetry를 사용하지 않는 것 찾기
rg "React\.lazy\(" src/ --include "*.tsx" --include "*.ts"
```

#### 2.3 IndexedDB 에러

```
UnknownError: Connection to Indexed Database server lost
```

- **원인**: 인앱 브라우저(KakaoTalk, Instagram)에서 IndexedDB 불안정
- **대응**: 외부 브라우저 유도 안내 표시 여부 확인
- **참고**: `lib/inAppBrowser.js`에서 인앱 브라우저 감지 로직 확인

#### 2.4 TypeError (null/undefined 접근)

```
TypeError: Cannot read properties of undefined (reading 'xxx')
```

- **원인**: 데이터 로딩 전 접근 또는 옵셔널 필드 미처리
- **확인**: 해당 컴포넌트에서 `loading` 상태 체크 여부
- **수정**: optional chaining (`?.`) 또는 early return 추가

### 3. 코드 위치 특정

```bash
# 스택 트레이스의 함수명/파일명으로 검색
rg "functionName" src/ --include "*.tsx" --include "*.ts"

# 에러 메시지 문자열로 검색
rg "에러 메시지 일부" src/ --include "*.tsx" --include "*.ts"
```

### 4. 수정 후 검증

1. 관련 단위 테스트 확인/추가
2. `npm run build` 빌드 성공 확인
3. 수정 배포 후 Sentry에서 해당 에러 재발 모니터링

## 자주 발생하는 Sentry 에러 패턴

| 에러 | 원인 | 대응 |
|------|------|------|
| `FirebaseError: Missing or insufficient permissions` | 보안 규칙 미비 | `firestore.rules` 수정 |
| `ChunkLoadError` | 배포 후 캐시된 이전 버전 | `lazyWithRetry` 확인 |
| `IndexedDB` 관련 | 인앱 브라우저 | 외부 브라우저 유도 |
| `TypeError: Cannot read properties` | null/undefined 접근 | optional chaining 추가 |
| `NetworkError` | 네트워크 불안정 | 재시도 로직 확인 (`useRetry`) |

## 예방 조치

- 새 Firestore 쿼리 추가 시 보안 규칙도 함께 업데이트
- lazy import는 반드시 `lazyWithRetry` 사용
- 서버 데이터 접근 전 `loading` 상태 체크 필수
- optional 필드는 `?.` 연산자로 안전 접근
