# 복돌이 — 슈퍼어드민 기관 관리 (`/admin`)

> **작성일**: 2026-02-18  
> **상태**: 요구사항 초안  
> **목적**: 시스템 관리자가 기관을 등록·관리하고, 기관 간 데이터 격리를 보장하는 구조 설계

---

## 1. 개요

복돌이를 **다중 기관(멀티테넌시)** 환경으로 전환하기 위한 슈퍼어드민 기능.  
시스템 관리자(슈퍼어드민)가 `/admin` 경로에서 기관을 생성·관리하고, 각 기관은 자기 데이터만 접근 가능하도록 한다.

### 핵심 원칙
- **데이터 격리**: 기관 A의 사용자는 기관 B의 데이터에 절대 접근 불가
- **슈퍼어드민 전용**: `/admin` 페이지는 시스템 관리자만 접근 가능
- **기존 구조 활용**: 현재 `organizations/{orgId}/` 구조를 그대로 활용

---

## 2. 사용자 역할 정의

| 역할 | 설명 | 접근 범위 |
|------|------|-----------|
| **슈퍼어드민** | 시스템 전체 관리자 | `/admin` + 모든 기관 데이터 |
| **기관 관리자** | 기관 내 근무표 관리 담당자 | 자기 기관 데이터만 |
| **일반 사용자** | 기관 소속 직원 (열람용, 추후 구현) | 자기 기관 데이터 열람만 |

### 역할 구분 방식
- Firebase Auth Custom Claims 사용
- 슈퍼어드민: `{ role: 'superadmin' }`
- 기관 관리자: `{ role: 'admin', orgId: 'org-xxx' }`
- 일반 사용자: `{ role: 'member', orgId: 'org-xxx' }`

---

## 3. 인증 (Firebase Authentication)

### 3-1. 로그인 방식
- **Google 로그인** (Firebase Auth — Google Provider)
- 최초 로그인 시 → 미승인 상태 (어떤 기관에도 소속되지 않음)
- 슈퍼어드민이 사용자를 기관에 배정해야 사용 가능

### 3-2. 로그인 흐름

```
사용자 → Google 로그인
  ├─ Custom Claims에 role 있음?
  │   ├─ role=superadmin → /admin 페이지 접근
  │   ├─ role=admin/member + orgId 있음 → 해당 기관 근무표 앱 접근
  │   └─ role 없거나 orgId 없음 → "승인 대기" 안내 화면
  └─ 최초 로그인 → users/{uid} 문서 자동 생성 → "승인 대기" 안내 화면
```

### 3-3. 로그인 UI
- 기존 앱 상단 또는 별도 `/login` 페이지에 Google 로그인 버튼
- 로그인 후 역할에 따라 자동 라우팅

---

## 4. Firestore 데이터 구조

### 4-1. 현재 구조 (유지)
```
organizations/{orgId}/
  ├── teams/{teamId}          ← 팀 데이터
  ├── rosters/{rosterId}      ← 월간 근무표
  ├── holidays/{year}         ← 공휴일
  ├── settings/{settingId}    ← 정산 설정
  └── changeHistory/{entryId} ← 수정 이력
```

### 4-2. 추가 구조

```
users/{uid}                   ← 사용자 프로필 (NEW)
  ├── email: string
  ├── displayName: string
  ├── photoURL: string
  ├── orgId: string | null    ← 소속 기관 (null이면 미배정)
  ├── role: string            ← 'superadmin' | 'admin' | 'member'
  ├── status: string          ← 'active' | 'pending' | 'disabled'
  ├── createdAt: timestamp
  └── lastLoginAt: timestamp

organizations/{orgId}         ← 기관 문서 (기존 확장)
  ├── orgName: string         ← (기존)
  ├── status: string          ← 'active' | 'disabled' (NEW)
  ├── createdAt: timestamp    ← (NEW)
  ├── updatedAt: timestamp    ← (기존)
  ├── adminUid: string        ← 기관 관리자 UID (NEW)
  └── memberCount: number     ← 소속 인원 수 캐시 (NEW)
```

---

## 5. `/admin` 페이지 기능 상세

### 5-1. 기관 관리

| 기능 | 설명 |
|------|------|
| **기관 목록** | 전체 기관 리스트 (이름, 상태, 생성일, 소속 인원 수) |
| **기관 생성** | 기관명 입력 → orgId 자동 생성 → Firestore 문서 생성 |
| **기관 수정** | 기관명 변경, 상태 변경 (active/disabled) |
| **기관 삭제** | 기관 비활성화 (데이터 보존) 또는 완전 삭제 (위험) |
| **기관 상세** | 클릭 → 해당 기관의 팀/직원/근무표 현황 요약 |

### 5-2. 사용자(직원) 관리

| 기능 | 설명 |
|------|------|
| **전체 사용자 목록** | 모든 등록된 사용자 (이메일, 소속 기관, 역할, 상태) |
| **승인 대기 목록** | 로그인했지만 기관 미배정인 사용자 목록 |
| **기관 배정** | 사용자를 특정 기관에 배정 (orgId + role 설정) |
| **역할 변경** | admin ↔ member 역할 전환 |
| **사용자 비활성화** | 특정 사용자 접근 차단 |

### 5-3. 대시보드 (선택)

| 항목 | 내용 |
|------|------|
| 전체 기관 수 | 활성/비활성 구분 |
| 전체 사용자 수 | 역할별 구분 |
| 승인 대기 수 | 배지 표시 |
| 최근 활동 로그 | 기관 생성/사용자 배정 등 |

---

## 6. `/admin` 페이지 UI 구성

```
┌──────────────────────────────────────────────────┐
│  🛡️ 복돌이 — 시스템 관리                          │
├──────────┬───────────────────────────────────────┤
│          │                                       │
│  📊 대시보드 │     [ 메인 콘텐츠 영역 ]              │
│  🏢 기관 관리 │                                    │
│  👥 사용자 관리│                                    │
│  📋 활동 로그 │                                    │
│          │                                       │
└──────────┴───────────────────────────────────────┘
```

- `/admin` 전용 사이드바 (기존 근무표 앱과 완전 분리)
- 반응형 레이아웃 (기존 앱과 동일한 디자인 시스템 사용)

---

## 7. Firestore Security Rules

```javascript
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    // ── 사용자 프로필: 본인만 읽기, 슈퍼어드민은 전체 접근 ──
    match /users/{uid} {
      allow read: if request.auth != null && (
        request.auth.uid == uid ||
        request.auth.token.role == 'superadmin'
      );
      allow write: if request.auth != null &&
        request.auth.token.role == 'superadmin';
    }

    // ── 기관 데이터: 해당 기관 소속만 접근 ──
    match /organizations/{orgId} {
      allow read: if request.auth != null && (
        request.auth.token.role == 'superadmin' ||
        request.auth.token.orgId == orgId
      );
      allow write: if request.auth != null && (
        request.auth.token.role == 'superadmin' ||
        (request.auth.token.orgId == orgId && request.auth.token.role == 'admin')
      );

      // 하위 컬렉션 (teams, rosters, holidays 등)
      match /{subcollection}/{docId} {
        allow read: if request.auth != null && (
          request.auth.token.role == 'superadmin' ||
          request.auth.token.orgId == orgId
        );
        allow write: if request.auth != null && (
          request.auth.token.role == 'superadmin' ||
          (request.auth.token.orgId == orgId && request.auth.token.role == 'admin')
        );
      }
    }
  }
}
```

### 규칙 요약

| 역할 | 자기 기관 읽기 | 자기 기관 쓰기 | 다른 기관 접근 |
|------|:---:|:---:|:---:|
| **슈퍼어드민** | ✅ | ✅ | ✅ (전체) |
| **기관 관리자** | ✅ | ✅ | ❌ |
| **일반 사용자** | ✅ | ❌ | ❌ |
| **미인증** | ❌ | ❌ | ❌ |

---

## 8. 라우팅 구조

| 경로 | 접근 권한 | 설명 |
|------|-----------|------|
| `/login` | 모두 | Google 로그인 페이지 |
| `/pending` | 미배정 사용자 | "승인 대기 중" 안내 페이지 |
| `/` | admin, member | 기관 근무표 앱 (기존) |
| `/admin` | superadmin만 | 슈퍼어드민 기관 관리 |

### 라우팅 가드 로직
```
1. 미로그인 → /login으로 리다이렉트
2. 로그인 + role 없음 → /pending
3. 로그인 + superadmin → /admin 접근 가능
4. 로그인 + admin/member + orgId 있음 → / 접근 가능
5. /admin 접근 시 superadmin 아니면 → / 로 리다이렉트
```

---

## 9. 구현 순서 (권장)

### Phase 1: 인증 기반
1. Firebase Auth 연동 (Google 로그인)
2. `/login` 페이지 생성
3. `users/{uid}` 문서 자동 생성 로직
4. 라우팅 가드 (AuthProvider 컴포넌트)

### Phase 2: 슈퍼어드민 페이지
5. `/admin` 레이아웃 + 사이드바
6. 기관 목록/생성/수정/삭제 UI
7. 사용자 목록/기관 배정 UI
8. Custom Claims 설정 (Firebase Admin SDK 또는 Cloud Functions)

### Phase 3: 보안 강화
9. Firestore Security Rules 업데이트
10. 기존 `firestore.js`에 인증 상태 연동 (`currentOrgId`를 로그인 사용자의 orgId로 자동 설정)

### Phase 4: 기능 통합
11. 기존 앱에 로그아웃 버튼 추가
12. 기관명 자동 표시 (로그인된 기관 정보 사용)
13. 승인 대기 화면 (`/pending`)

---

## 10. 기술적 고려사항

### Custom Claims 설정 방법
- Firebase Admin SDK는 서버에서만 사용 가능
- **방법 1**: Firebase Cloud Functions로 API 엔드포인트 생성 (권장)
- **방법 2**: Firebase Console에서 수동 설정 (초기 슈퍼어드민만)
- **방법 3**: 별도 Node.js 스크립트 실행

### 최초 슈퍼어드민 설정
- 최초 1회는 Firebase Console 또는 스크립트로 슈퍼어드민 권한 부여
- 이후 슈퍼어드민이 `/admin`에서 다른 사용자에게 권한 부여

### 기존 데이터 마이그레이션
- 현재 `default-org` 데이터는 그대로 유지
- 새 기관 생성 시 새로운 orgId 부여
- 기존 데이터를 특정 기관으로 이관하는 마이그레이션 스크립트 필요 가능

---

## 11. 보류/추후 검토 항목

| 항목 | 상태 | 비고 |
|------|------|------|
| 기관 관리자가 직접 직원 초대 | 추후 | 현재는 슈퍼어드민이 배정 |
| 초대 링크/코드 방식 가입 | 추후 | 셀프서비스 가입 |
| 기관별 요금제/플랜 | 추후 | 사용량 제한 등 |
| 일반 사용자(member) 전용 화면 | 추후 | 근무표 열람 전용 |
| 감사 로그 (audit log) | 추후 | 누가 언제 로그인했는지 등 |
| 기관 간 데이터 이전 | 추후 | 기관 합병/분리 시 |
