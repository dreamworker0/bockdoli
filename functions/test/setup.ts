/**
 * 에뮬레이터 통합 테스트 공통 준비 — 테스트 파일보다 먼저 실행된다(vitest.emulator.config.js setupFiles).
 *
 * functions/src 모듈 중 일부(joinOrganization 등)는 import 시점에 getFirestore()를 호출하므로
 * Admin 앱을 여기서 먼저 초기화한다. Admin SDK는 emulators:exec 가 넣어 주는
 * *_EMULATOR_HOST 환경변수를 보고 에뮬레이터로 연결된다.
 */
import { getApps, initializeApp } from "firebase-admin/app";
import { BUCKET, PROJECT_ID } from "./helpers";

const REQUIRED_ENV = ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST", "FIREBASE_STORAGE_EMULATOR_HOST"];
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
if (missing.length > 0) {
    throw new Error(
        `에뮬레이터 환경변수가 없습니다: ${missing.join(", ")} — npm run test:emulator 로 실행하세요.`
    );
}

// 실제 프로젝트로 새지 않도록 demo 프로젝트로 고정
process.env.GCLOUD_PROJECT = PROJECT_ID;

if (getApps().length === 0) {
    initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET });
}
