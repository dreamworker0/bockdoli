/**
 * 전역 함수 옵션
 *
 * firebase-functions는 onCall 정의 시점에 전역 옵션의 enforceAppCheck를 읽는다.
 * 따라서 이 모듈은 index.ts의 첫 import여야 한다(다른 함수 모듈보다 먼저 로드).
 */
import { setGlobalOptions } from "firebase-functions/v2";

// 모든 Callable에 App Check 강제 — 유효한 토큰 없는 호출은 함수 실행 전에 거부된다.
// (onRequest·트리거·스케줄 함수에는 영향 없음)
setGlobalOptions({ enforceAppCheck: true });
