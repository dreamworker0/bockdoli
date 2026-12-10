---
description: Cloud Functions 코딩 컨벤션. functions/ 디렉터리의 코드를 작성하거나 수정할 때 반드시 따른다.
---

# ☁️ Cloud Functions 코딩 컨벤션

이 문서는 `functions/` 디렉터리의 Cloud Functions 백엔드 코드를 작성할 때 따라야 할 규칙이다.

> 프론트엔드(React) 코드 규칙은 `coding-conventions.md`를 참고한다.

---

## 1. 기술 스택

- **런타임**: Node.js 24 (`engines.node: "24"`)
- **언어**: TypeScript — 소스는 `functions/src/*.ts`, `tsc`로 `lib/`에 컴파일 (`main: lib/functions/src/index.js`). `lib/`는 직접 수정 금지
- **프론트와 공유하는 코드**: 루트 `shared/*.ts`(예: `miniMarkdown.ts` — 의견 답변 마크다운 해석)는 `rootDir: ".."`로 함께 컴파일되어 `lib/shared/`로 나간다. 런타임 import 없는 순수 코드만 둔다. 배포 제외 목록(`firebase.json` `ignore`)은 최상위 `/src`만 뺀다 — `src`로 쓰면 `lib/functions/src`까지 빠진다
- **모듈 문법**: ESM `import` / `export` (TS 소스 기준)
- **Firebase**: `firebase-admin`, `firebase-functions` v6 (2nd gen)
- **주요 라이브러리**: `googleapis`, `@google/genai`, `nodemailer`(이메일 발송 — Gmail SMTP), `sharp`

---

## 2. 파일 구조 규칙

### 2.1 모듈 분리 원칙

- **1개 파일 = 1개 기능 영역**: 파일 이름이 기능을 대표 (예: `syncHolidays.ts`, `analyzeOrgDocument.ts`)
- **index.ts는 등록만**: 비즈니스 로직 없이 re-export만 작성
- **헬퍼 모듈**: 여러 함수에서 공유하는 로직은 별도 파일로 분리 (예: `sendNotification.ts`, `helpers.ts`)

### 2.2 index.ts 등록 패턴

```ts
// 기능 설명 주석 후 re-export
// 공휴일 동기화 (매일 06:00 KST)
export { syncHolidays } from "./syncHolidays";
```

### 2.3 Firebase Admin 초기화

```ts
// index.ts에서 최초 1회만 호출
import { initializeApp } from "firebase-admin/app";
initializeApp();

// 개별 모듈에서는 서비스만 가져옴
import { getFirestore } from "firebase-admin/firestore";
const db = getFirestore();
```

---

## 3. 함수 유형별 설정

### 3.1 HTTP 함수

```ts
import { onRequest } from "firebase-functions/v2/https";

export const myFunction = onRequest(
    {
        region: "asia-northeast3",
        cors: true,
    },
    async (req, res) => { ... }
);
```

- **리전**: `asia-northeast3` (서울) 고정 — `globalOptions.ts`의 `setGlobalOptions`가 모든 함수의 기본값으로 지정한다
- **CORS**: `cors: true` 필수
- **메모리/타임아웃**: 무거운 작업은 명시 (`memory: "512MiB"`, `timeoutSeconds: 120`)

### 3.2 스케줄 함수

```ts
import { onSchedule } from "firebase-functions/v2/scheduler";

export const mySchedule = onSchedule(
    {
        schedule: "every 5 minutes",
        timeZone: "Asia/Seoul",
        retryCount: 0,
    },
    async function () { ... }
);
```

- **타임존**: `Asia/Seoul` 고정 — 이때 cron 식은 **KST 기준**이다(`"0 3 * * *"` = 새벽 3시 KST). UTC로 환산해 적지 않는다
- **retryCount**: 일반적으로 `0` (중복 실행 방지)

### 3.3 Firestore 트리거

```ts
import { onDocumentCreated, onDocumentUpdated, onDocumentDeleted }
    from "firebase-functions/v2/firestore";
```

- **무한 루프 방지**: 트리거가 같은 문서를 수정하는 경우, `syncSource` 같은 플래그로 제어
- **calendarEventId 패턴**: 외부 ID를 Firestore에 저장할 때, 해당 업데이트가 트리거를 다시 호출하지 않도록 조건 추가

---

## 4. 에러 처리

```js
try {
    // 비즈니스 로직
    console.log("성공 메시지:", docId);
} catch (err) {
    console.error("실패 설명:", err.message);
    // HTTP 함수: res.status(500).json({ error: err.message });
    // 트리거: 에러를 로그만 남기고 throw 하지 않음 (재시도 방지)
    // 스케줄: 멱등한 작업(백업·퍼지)은 실패 시 throw — Scheduler 재시도·오류 감지가 동작하도록
}
```

### 에러 처리 규칙

1. **HTTP 함수**: try-catch로 감싸고 `res.status(500).json()`으로 응답
2. **트리거/스케줄 함수**: 개별 항목 처리 실패 시 로그만 남기고 계속 진행 (전체 실패 방지). 단 멱등한 스케줄 작업(`autoPurgeOrgs`·`backupFirestore`)은 실패가 있으면 마지막에 throw해 실패를 드러낸다
3. **로그 언어**: 영문 + 한글 혼용 허용 (Firebase 로그에서 검색 용이)
4. **개인정보 로그**: 이메일·UID·전화번호·이름은 `mask.ts`(`maskEmail`·`maskUid`·`maskPhone`·`maskName`)로 가려서 남긴다

---

## 5. 환경변수

전체 목록과 각 변수의 용도·폴백 동작은 `functions/.env.example`에 있다.

```bash
# functions/.env (배포 시 자동 적용) — 템플릿: functions/.env.example
GEMINI_API_KEY=...        # 기관 서류 AI 분석
GMAIL_USER=...            # 승인·반려 메일 SMTP
GMAIL_APP_PASSWORD=...    # 앱 비밀번호(16자)
ADMIN_EMAIL=...           # 신규 신청 알림 수신
APP_URL=...               # 메일 본문 링크
HOLIDAY_API_KEY=...       # 공공데이터포털 특일정보
ALIMTALK_PROXY_URL=...    # 카카오 알림톡 프록시
ALIMTALK_PROXY_TOKEN=...  # 프록시 인증 토큰
```

`GCLOUD_PROJECT`·`GCP_PROJECT`는 런타임이 주입하므로 `.env`에 넣지 않는다.

```js
// 사용
const apiKey = process.env.GEMINI_API_KEY;
```

> ⚠️ `.env` 파일은 `.gitignore`에 등록되어 있다. 새 환경변수 추가 시 팀원에게 공유 필요.

---

## 5.1 Gemini AI 모델 규칙

> ⚠️ **gemini-2.x 계열은 쓰지 않는다.** 2.0은 종료됐고, 2.5는 2026-12-01부터 Gemini Developer API에서 다른 모델로 자동 라우팅된다(Vertex/Agent Platform에서는 이미 종료). 프리뷰(`-preview`) 모델도 예고 없이 종료되므로 운영 코드에 쓰지 않는다.

- **현재 사용 모델** (2026-11-28 실측 비교로 선정, 근거는 각 상수 주석)
  - 증빙서류 판독(서버): `gemini-3.5-flash-lite` — `functions/src/analyzeOrgDocument.ts`의 `DOCUMENT_MODEL`
  - 근무패턴 생성(클라이언트, Firebase AI Logic): `gemini-4-hydrogen`, thinkingLevel `MEDIUM` — `src/lib/aiPattern/model.ts`의 `PATTERN_MODEL`
- **Gemini 4 주의**: `thinkingBudget`을 넣으면 400 오류다. `thinkingLevel`만 쓴다.
- **모델을 바꿀 때**: 블로그 벤치마크 대신 실제 프롬프트로 후보를 비교한다(패턴은 슈퍼관리자 `AiModelComparison`). Gemini API 키는 선불 크레딧이라 대량 비교 전에 AI Studio 결제 잔액을 확인한다.

---

## 6. 푸시 알림 (sendNotification)

```ts
import { sendPushToOrg } from "./sendNotification";

// 특정 사용자 제외하고 기관 전체에 푸시
await sendPushToOrg(
    organizationId,
    { title: '알림 제목', body: '알림 내용' },
    excludeUid  // 선택: 이 UID는 알림에서 제외
);
```

---

## 7. 배포

```bash
# Functions만 배포
firebase deploy --only functions

# 특정 함수만 배포
firebase deploy --only functions:functionName
```

> ⚠️ 배포 전 반드시 Node 24 확인: `fnm use 24 && node --version`
