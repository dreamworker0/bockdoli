import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import type { Messaging } from 'firebase/messaging';
// firebase/messaging은 getMessagingInstance()에서 동적 import (번들 최적화)

// 환경변수 값 정제 — 붙여넣기 과정에서 값 앞뒤에 섞이는 BOM(U+FEFF)·공백을 제거한다.
// (오염된 .env / GitHub Secret으로도 안전. BOM이 API 키에 붙으면 auth 전체가 깨진다.)
export const cleanEnv = (v: unknown): string | undefined => {
    if (typeof v !== 'string') return undefined;
    // trim()은 ECMAScript WhiteSpace(U+FEFF/BOM 포함)를 앞뒤에서 제거한다.
    return v.trim() || undefined;
};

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

// Firestore 비동기 assertion 에러를 전역으로 잡아 크래시 방지
if (typeof window !== 'undefined') {
    window.addEventListener('error', (event) => {
        if (event?.message?.includes('INTERNAL ASSERTION FAILED') ||
            event?.message?.includes('Failed to obtain exclusive access')) {
            console.warn('Firestore 지속성 에러 억제:', event.message);
            event.preventDefault();
            return true;
        }
    });
    window.addEventListener('unhandledrejection', (event) => {
        const msg = event?.reason?.message || String(event?.reason || '');
        if (msg.includes('INTERNAL ASSERTION FAILED') ||
            msg.includes('Failed to obtain exclusive access')) {
            console.warn('Firestore 지속성 에러 억제:', msg);
            event.preventDefault();
        }
    });
}

let db: Firestore;
try {
    db = initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
} catch (err) {
    const e = err as { code?: string; message?: string };
    const errMsg = e?.message || '';
    // 이미 초기화된 경우(PWA 재시작 등) 기존 인스턴스 재사용
    if (e?.code === 'failed-precondition' || errMsg.includes('already initialized')) {
        db = getFirestore(app);
    } else if (errMsg.includes('exclusive access') || errMsg.includes('INTERNAL ASSERTION')) {
        // IndexedDB 지속성 실패 시 메모리 캐시로 폴백
        console.warn('IndexedDB 지속성 사용 불가, 메모리 캐시로 전환:', err);
        try {
            db = initializeFirestore(app, {
                localCache: memoryLocalCache(),
            });
        } catch {
            db = getFirestore(app);
        }
    } else {
        console.warn('Firestore 초기화 실패, 기본 설정으로 시도:', err);
        // 여기서도 실패하면 앱은 어차피 동작 불가 — throw로 조기 실패
        db = getFirestore(app);
    }
}
export { db };
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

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
