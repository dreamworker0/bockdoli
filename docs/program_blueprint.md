# 복돌이2 — 프로그램 종합 계획서 (원페이지)

> **목적**: 사회복지시설 교대근무표 관리 SaaS 웹앱  
> **대상 사용자**: 사회복지시설 관리자(PC) · 직원(모바일)  
> **원본 코드**: `d:\apps\복돌이2` (React + Vite + Firebase)  

---

## 1. 기술 스택

| 영역 | 기술 | 비고 |
|------|------|------|
| 프론트엔드 | **React 19** (Vite 6) | JSX, React.lazy 코드 스플리팅 |
| 스타일링 | **Vanilla CSS** | CSS변수 기반 테마 (다크/라이트) |
| 백엔드/DB | **Firebase Firestore** | 멀티테넌시 `/organizations/{orgId}/...` |
| 인증 | **Firebase Auth** | Google 로그인 |
| 호스팅 | **Firebase Hosting** | SPA 모드 |
| 엑셀 | **ExcelJS + file-saver** | 동적 import |
| PDF | **jsPDF + html2canvas** | 서식 출력용 |
| AI | **Gemini API** | 자연어 → 근무패턴 생성 |
| 공휴일 | **공공데이터포털 API** | 한국천문연구원 특일정보 |
| 테스트 | **Vitest + Testing Library** | |

---

## 2. 사용자 역할 & 인증 체계

```
superAdmin ─── 시스템 전체 관리 (기관 독립)
  ├── 기관 생성/삭제, 플랜 관리, 슈퍼관리자 추가/삭제
  └── 근무표 관리 섹션 숨김

admin ──────── 기관 관리자 (기관 소속)
  ├── 근무표 설정·생성·관리, 직원 관리, 정산
  └── 연장근로 승인/반려, 대시보드

employee ───── 일반 직원 (기관 소속)
  ├── 개인 근무 조회 (캘린더)
  └── 연장근로 신청
```

**접근 흐름**: 미로그인 → `LoginPage` → 기관 미소속 → `OrgSelector` (초대 코드 가입) → 메인 앱

---

## 3. Firestore 데이터 모델

```
/users/{uid}                         ← 사용자 프로필 (role, orgId)
/invites/{code}                      ← 초대 코드
/sharedLinks/{token}                 ← 공유 근무표 토큰
/orgApplications/{appId}             ← 기관 신청 (셀프서비스)
/organizations/{orgId}               ← 기관 정보 (이름, 플랜, 생성일)
  ├── /members/{uid}                 ← 기관 멤버 (role)
  ├── /employees/{empId}             ← 직원 정보 (이름, linkedUid)
  ├── /teams/{teamId}                ← 팀 설정 (직군, 기산점, 패턴타입, 근무종류표)
  │     ├── /patterns/{patternId}    ← 근무패턴
  │     ├── /roster/{YYYY-MM}        ← 월간 근무표
  │     ├── /originalRoster/{YYYY-MM}← 원본 근무표
  │     └── /history/{historyId}     ← 수정 이력
  ├── /holidays/{year}               ← 공휴일 (캐싱)
  ├── /settings/{doc}                ← 정산 설정
  ├── /overtimeRequests/{reqId}      ← 연장근로 신청
  └── /notifications/{notifId}       ← 알림
```

---

## 4. 핵심 비즈니스 로직

### 4-1. 근무 종류 정의
- 코드(1~2글자), 명칭, 출퇴근 시각, 휴게시간, 실근로시간, 야간근로시간
- 법정휴게 자동 계산: 4.5h→0.5h, 9h→1h, 13.5h→1.5h, 18h→2h, 22.5h→2.5h
- 야간근로 자동 계산: 22:00~06:00 구간

### 4-2. 근무 패턴
- **공통형**: 전직원 동일 패턴 순환 (예: 주-주-야-야-비-비)
- **개별형**: 직원별 개별 패턴 지정
- 5인조~13인조 기본 패턴 템플릿 내장 (`patterns.json` — 473KB)
- AI 패턴 생성: 자연어 입력 → Gemini API → 패턴 자동 생성

### 4-3. 월간 근무표 자동 생성
- 패턴 기반 해당 월 근무표 자동 생성
- 패턴 저장 시 3개월치 자동 생성 (`autoGenerateRosters`)
- 공휴일 자동 조정 (전일 야간→휴, 다음날 조근→종일 등)
- 수동 변경: 셀별 근무 교환, 휴가, 추가근무
- 원본 보존 + 변경 diff 하이라이트 + 비교 뷰

### 4-4. 가산수당 정산 (`settlementCalc.js`)

| 항목 | 공식 | 설명 |
|------|------|------|
| **연장근로(a)** | 주40h 초과분 (일반) / 월간합산 (유연) | 1주 기산점 기반 |
| **야간근로(b)** | 22:00~06:00 구간 | 자동 계산 |
| **S1** | a + b/3 | 연장+야간/3 (40h 기준관리) |
| **휴일근로 8h이내(c)** | 휴일근로 중 8h 이하 | |
| **휴일근로 8h초과(d)** | 휴일근로 중 8h 초과 | |
| **S2** | c + d×4/3 | 휴일근로 가산 |
| **S3** | S1 + S2 | 가산수당 합계 |

- **1주 기산점**: 일요일 / 월요일 / 1일 (설정 가능)
- **전월 이월 합산**: 기산점 1일일 때 전월 마지막 주 합산 여부
- **유급휴가 산입**: 유급휴가가 법정근로시간에 산입되는지 여부
- **법정근로시간 계산**: 역일수 방식 / 역일수-휴일수 방식

### 4-5. 검증 & 경고 (`validators.js`)

| 수준 | 항목 |
|------|------|
| 🔴 법적 위반 | 주 52시간 초과, 연장근로 12시간 초과, 법정휴게 미달 |
| 🟡 권장 위반 | 주 40시간 미만, 6일 연속근무, 주 6회 이상, 근무간 휴식 11h 미만, 만→조/야→주 연결 |
| 🔵 정보 | 야간근무 간격 불균등, 주말 인력 부족 |

### 4-6. 1일 근로시간 가감
- 일별 출퇴근/휴게/실근로/야간시간을 수동 override
- 변경 시 가산수당 자동 재계산

---

## 5. 페이지 & 컴포넌트 구성

| # | 페이지 | 컴포넌트 | 접근 | 설명 |
|---|--------|----------|------|------|
| 1 | 대시보드 | `Dashboard` | admin | 팀 현황, 경고 알림, 최근 변경사항 |
| 2 | 직원관리 | `EmployeeManager` | admin | CRUD + 엑셀 가져오기 + 사용자 초대 통합 |
| 3 | 팀설정 | `TeamSettings` | admin | 팀 생성, 직군/기산점/패턴타입 설정 |
| 4 | 근무종류 | `ShiftTypeManager` | admin | 근무코드 정의 (출퇴근/휴게/야간) |
| 5 | 근무패턴 | `PatternEditor` | admin | 공통/개별 패턴 편집, 검증, AI 생성 |
| 6 | 월간 근무표 | `MonthlyRoster` | admin | 자동생성, 수동변경, 원본비교, 변경영향 팝업 |
| 7 | 통합 근무표 | `IntegratedRoster` | admin | 가로형, 피벗(세로형), 가산수당 통합 |
| 8 | 개인 근무 | `MySchedule` | 전체 | 캘린더, S1 게이지, 연장근로 신청 |
| 9 | 근로신청 관리 | `OvertimeRequestManager` | admin | 연장근로 승인/반려 |
| 10 | 정산 | `WorkHoursAnalyzer` | admin | 근로시간 분석 |
| 11 | 서식 출력 | `FormExport` | admin | 서식 1~5 엑셀/PDF 출력 |
| 12 | 수정이력 | `ChangeHistory` | admin | 타임라인 + diff + 되돌리기 |
| 13 | 설정 | `SettlementSettings` | admin | 정산설정, 공휴일, 백업/복원 |
| 14 | 기관관리 | `SuperAdminPanel` | superAdmin | 기관 생성/삭제/플랜 관리 |
| 15 | 슈퍼관리자 | `SuperAdminManager` | superAdmin | 슈퍼관리자 추가/삭제 |
| 16 | 공유 근무표 | `SharedRosterView` | 비로그인 가능 | 읽기전용 공유 URL |

---

## 6. 소스 디렉토리 구조

```
src/
├── App.jsx              ← 메인 앱 (라우팅, 레이아웃, React.lazy)
├── main.jsx             ← 엔트리 포인트
├── index.css            ← 전체 스타일 (96KB, CSS변수 테마)
├── components/          ← UI 컴포넌트 (33개)
│   ├── Dashboard.jsx         대시보드
│   ├── MonthlyRoster.jsx     월간 근무표 (64KB, 최대 컴포넌트)
│   ├── IntegratedRoster.jsx  통합 근무표 (72KB)
│   ├── MySchedule.jsx        개인 일정 (60KB)
│   ├── PatternEditor.jsx     패턴 편집기 (53KB)
│   ├── TeamSettings.jsx      팀 설정 (60KB)
│   ├── ...
│   └── pattern/              패턴 하위 컴포넌트 (3개)
├── lib/                 ← 비즈니스 로직 (16개 모듈)
│   ├── firestore.js          DB 레이어 (49KB, 최대 모듈)
│   ├── settlementCalc.js     가산수당 정산 (19KB)
│   ├── validators.js         검증/경고 (33KB)
│   ├── calculations.js       근로시간 계산
│   ├── constants.js          상수 정의
│   ├── excelExport.js        엑셀 내보내기
│   ├── rosterGenerator.js    근무표 생성
│   ├── holidayApi.js         공휴일 API
│   ├── overtimeOptimizer.js  연장근로 최적화
│   └── ...
├── contexts/            ← React Context
│   └── AuthContext.jsx       인증 컨텍스트
├── hooks/               ← Custom Hooks (3개)
│   ├── useHolidays.js
│   ├── useSettlementSettings.js
│   └── useUndoRedo.js
└── data/                ← 정적 데이터
    ├── patterns.json         기본 패턴 템플릿 (473KB)
    └── holidays.js           폴백 공휴일 데이터
```

---

## 7. 주요 기능 플로우

### 근무표 생성 ~ 정산 전체 흐름

```mermaid
flowchart TD
    A["① 팀 생성\n(직군/기산점/주휴일)"] --> B["② 근무종류 정의\n(코드/출퇴근/휴게/야간)"]
    B --> C["③ 근무패턴 설정\n(공통형/개별형)"]
    C --> D["④ 월간 근무표 자동생성"]
    D --> E["⑤ 공휴일 자동조정"]
    E --> F["⑥ 수동 변경\n(교환/휴가/추가근무)"]
    F --> G["⑦ 변경 영향 검증\n(52h/S1 경고)"]
    G --> H["⑧ 가산수당 자동계산\n(S1/S2/S3)"]
    H --> I["⑨ 서식 출력\n(엑셀/PDF 1~5호)"]
```

### 인증 & 접근 흐름

```mermaid
flowchart LR
    A["Google 로그인"] --> B{기관 소속?}
    B -- No --> C["OrgSelector\n(초대코드 입력)"]
    C --> D["기관 가입"]
    B -- Yes --> E{역할?}
    E -- superAdmin --> F["시스템 관리"]
    E -- admin --> G["근무표 관리"]
    E -- employee --> H["개인 근무 조회"]
```

---

## 8. Firestore 보안 규칙 요약

| 컬렉션 | 읽기 | 쓰기 | 삭제 |
|--------|------|------|------|
| `users/{uid}` | 본인 + 같은 기관 admin + superAdmin | 본인 (role 변경 제한) + admin + superAdmin | ❌ |
| `organizations/{orgId}` | 인증 사용자 | admin + superAdmin | superAdmin만 |
| `.../members/{uid}` | 기관 멤버 + superAdmin | admin + superAdmin | admin + superAdmin + 본인(나가기) |
| `.../employees/{empId}` | 기관 멤버 + superAdmin | admin + superAdmin | admin + superAdmin |
| `.../teams 등 하위` | 기관 멤버 + superAdmin | admin + superAdmin | admin + superAdmin |
| `invites/{code}` | 인증 사용자 | admin + superAdmin | ❌ |
| `sharedLinks/{token}` | **전체 (비인증 포함)** | admin + superAdmin | admin + superAdmin |
| `notifications/{id}` | 본인만 | 기관 멤버 | ❌ |

---

## 9. 서식 출력 (5종)

| 서식 | 명칭 | 내용 |
|------|------|------|
| 서식1 | 일일 근로시간 확인표 (표1) | 직원별 월간 일일 근로시간 |
| 서식1 | 일일 근로시간 확인표 (표2) | 실제 종료시각 변경 반영 |
| 서식2 | 월간 근로시간 정산표 | 연장/야간/휴일 정산 |
| 서식3 | 연장근로 사전 합의서 | |
| 서식4 | 야간근로 사전 합의서 | |
| 서식5 | 휴일근로 사전 합의서 | |

---

## 10. 미반영 / 향후 확장 가능 항목

| # | 항목 | 설명 |
|---|------|------|
| 1 | **셀프서비스 기관 등록** | 기관 자가 신청 → 검토 → 승인 (현재 수동) |
| 2 | 프로덕션 CORS 프록시 | 공휴일 API용 Firebase Cloud Functions |
| 3 | PWA / 네이티브 앱 | 모바일 푸시 알림 |
| 4 | 가산수당 금액 표시 | 통상시급 × 시수 |
| 5 | FCM 푸시 알림 | 현재 In-App 알림만 |
| 6 | Sentry 에러 모니터링 | 키 발급 대기 중 |

---

## 11. 핵심 수치 요약

| 항목 | 수치 |
|------|------|
| 컴포넌트 수 | 33개 + 하위 3개 |
| 비즈니스 로직 모듈 수 | 16개 |
| 전체 CSS | ~96KB (단일 파일) |
| 최대 컴포넌트 | `IntegratedRoster.jsx` (72KB) |
| 최대 로직 모듈 | `firestore.js` (49KB) |
| 패턴 템플릿 데이터 | `patterns.json` (473KB) |
| 의존성 (production) | 6개 (React, Firebase, ExcelJS, jsPDF 등) |
| Firestore 보안 규칙 | 159줄 |

---

> **이 계획서는 기존 복돌이2의 전체 구조와 기능을 한 눈에 파악하기 위한 참고 문서입니다.**  
> 처음부터 다시 만들 때, 각 섹션을 기준으로 구현 범위와 우선순위를 결정하세요.
