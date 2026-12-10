---
name: add-cloud-function
description: functions/ 디렉터리에 새 Cloud Function을 추가하고 index.js에 등록하는 패턴 가이드
---

# Cloud Function 추가 스킬

## functions/ 디렉터리 구조

```
functions/
├── src/                     ← TypeScript 소스 (새 함수는 여기에 작성)
│   ├── index.ts             ← 엔트리 (모든 함수를 re-export)
│   ├── helpers.ts           ← 공용 헬퍼 (함수 등록 X)
│   ├── sendNotification.ts  ← 헬퍼 모듈 (FCM 푸시·인앱 알림, 함수 등록 X)
│   ├── globalOptions.ts     ← 전역 옵션 (App Check 강제 — index.ts 첫 import)
│   ├── joinOrganization.ts  ← onCall 함수 (초대 코드 가입)
│   ├── analyzeOrgDocument.ts ← Firestore 트리거 (기관 신청 AI 자동 검증)
│   ├── notifyNewApplication.ts ← Firestore 트리거 (신규 신청 이메일 알림)
│   ├── onRequestApproved.ts ← Firestore 트리거 (요청 승인 시 근무표 반영)
│   ├── onRequestNotify.ts   ← Firestore 트리거 (요청 생성/검토 알림)
│   ├── syncHolidays.ts      ← 스케줄 함수 (공휴일 동기화, 매일 06:00 KST)
│   ├── backupFirestore.ts   ← 스케줄 함수 (Firestore 백업)
│   └── autoPurgeOrgs.ts     ← 스케줄 함수 (삭제된 기관 자동 퍼지)
├── lib/                     ← tsc 빌드 산출물 (직접 수정 금지)
├── tsconfig.json
├── package.json             ← Node 24, firebase-functions v6, main: lib/functions/src/index.js (rootDir ".." — ../shared 함께 컴파일)
└── .env                     ← 환경변수 (API 키 등)
```

## 함수 유형별 템플릿

### 1. onCall 함수

```ts
// src/newFunction.ts
import { onCall, HttpsError } from "firebase-functions/v2/https";

export const myFunction = onCall(
    {
        region: "asia-northeast3",
        // App Check는 globalOptions.ts에서 전역 강제 — 개별 지정 불필요
        // 비로그인·익명 사용자가 호출하는 공개 진입점이면: consumeAppCheckToken: true
        //   (클라이언트도 httpsCallable(..., { limitedUseAppCheckTokens: true }) 필수)
        // 필요 시: memory: "512MiB", timeoutSeconds: 60
    },
    async (request) => {
        // 인증 확인
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
        }

        const { param1, param2 } = request.data;

        try {
            // 비즈니스 로직
            return { success: true, data: result };
        } catch (err) {
            console.error("myFunction 실패:", err.message);
            throw new HttpsError("internal", err.message);
        }
    }
);
```

### 2. HTTP 함수 (onRequest)

```ts
// src/newFunction.ts
import { onRequest } from "firebase-functions/v2/https";

export const myFunction = onRequest(
    {
        region: "asia-northeast3",
        cors: true,
        // 필요 시: memory: "512MiB", timeoutSeconds: 120
    },
    async (req, res) => {
        try {
            // 비즈니스 로직
            res.json({ success: true, data: result });
        } catch (err) {
            console.error("myFunction 실패:", err.message);
            res.status(500).json({ error: err.message });
        }
    }
);
```

### 3. 스케줄 함수 (onSchedule)

```ts
import { onSchedule } from "firebase-functions/v2/scheduler";

export const myScheduledFn = onSchedule(
    {
        schedule: "every 1 hours",
        timeZone: "Asia/Seoul",
        retryCount: 0,
    },
    async () => {
        // 비즈니스 로직
    }
);
```

### 4. Firestore 트리거

```ts
import { onDocumentCreated } from "firebase-functions/v2/firestore";

export const onItemCreated = onDocumentCreated(
    "collectionName/{docId}",
    async (event) => {
        const data = event.data.data();
        const docId = event.params.docId;

        try {
            // 비즈니스 로직
            console.log("처리 완료:", docId);
        } catch (err) {
            console.error("처리 실패:", docId, err.message);
        }
    }
);
```

## index.ts 등록 절차

새 파일을 만들었으면 `src/index.ts`에 등록합니다:

```ts
// 새 기능 이름 (한글 설명)
export { myFunction } from "./newFunction";
```

> ⚠️ `src/index.ts`에서 re-export하지 않으면 배포되지 않는다.

## 환경변수

API 키 등은 `functions/.env` 파일에 추가합니다:

```bash
# functions/.env
MY_API_KEY=abcdef123456
```

코드에서 사용:
```js
const apiKey = process.env.MY_API_KEY;
```

## 주의사항

1. **TypeScript 소스**: `functions/src/*.ts`에 작성. 배포 시 `tsc`가 `lib/`로 컴파일하며, `lib/`는 직접 수정하지 않는다
2. **리전**: `asia-northeast3` (서울) 고정
3. **Node 버전**: 22 (package.json `engines.node`로 지정)
4. **Firebase Admin**: `index.js`에서 한 번만 초기화. 개별 모듈에서는 `getFirestore()` 등만 호출
5. **에러 로깅**: `console.error('한글 설명:', err.message)` 형식
6. **CORS**: HTTP 함수는 `cors: true` 옵션 사용

## 배포 및 검증

```bash
# Functions만 배포 (/deploy-functions 워크플로우 사용)
firebase deploy --only functions

# 로그 확인 (/logs 워크플로우 사용)
firebase functions:log --limit 50
```
