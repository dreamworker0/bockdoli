import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import type { Messaging } from 'firebase/messaging';
// firebase/messaging은 getMessagingInstance()에서 동적 import (번들 최적화)
import { cleanEnv } from './env';

const firebaseConfig = {
    apiKey: cleanEnv(import.meta.env.VITE_FIREBASE_API_KEY),
    authDomain: cleanEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
    projectId: cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID),
    storageBucket: cleanEnv(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: cleanEnv(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: cleanEnv(import.meta.env.VITE_FIREBASE_APP_ID),
};

const app = initializeApp(firebaseConfig);

// App Check — reCAPTCHA v3. VITE_RECAPTCHA_SITE_KEY가 설정된 경우에만 활성화되며,
// 미설정 시 기존과 완전히 동일하게 동작한다(no-op). 강제(enforce)는 콘솔·Callable에서
// 별도 단계로 전환한다 — 롤아웃 절차는 CHANGELOG.md 참조.
const recaptchaSiteKey = cleanEnv(import.meta.env.VITE_RECAPTCHA_SITE_KEY);
if (recaptchaSiteKey) {
    if (import.meta.env.DEV) {
        // 로컬 개발: 디버그 토큰 사용 — 최초 실행 시 콘솔에 출력되는 토큰을
        // Firebase 콘솔 App Check > 디버그 토큰에 등록한다
        (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    try {
        initializeAppCheck(app, {
            provider: new ReCaptchaV3Provider(recaptchaSiteKey),
            isTokenAutoRefreshEnabled: true,
        });
    } catch (err) {
        // App Check 실패가 앱 자체를 막지 않도록 — 미강제 단계에선 토큰 없이도 동작
        console.warn('App Check 초기화 실패:', err);
    }
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// db·storage는 firebaseDb.ts로 분리했다 — firebase/firestore(약 529KB)가
// auth만 필요한 초기 로딩 경로까지 끌려오는 것을 막기 위함이다.

// FCM — 브라우저 지원 시에만 초기화 (동적 import로 번들 최적화)
let _messaging: Messaging | null = null;
let _messagingInit = false;

export async function getMessagingInstance(): Promise<Messaging | null> {
    if (_messagingInit) return _messaging;
    _messagingInit = true;
    try {
        const { getMessaging, isSupported } = await import('firebase/messaging');
        const supported = await isSupported();
        _messaging = supported ? getMessaging(app) : null;
    } catch {
        _messaging = null;
    }
    return _messaging;
}

export default app;
