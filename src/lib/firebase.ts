import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
// firebase/messaging은 getMessagingInstance()에서 동적 import (번들 최적화)

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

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

let db;
try {
    db = initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
} catch (err) {
    const errMsg = err?.message || '';
    // 이미 초기화된 경우(PWA 재시작 등) 기존 인스턴스 재사용
    if (err?.code === 'failed-precondition' || errMsg.includes('already initialized')) {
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
        try {
            db = getFirestore(app);
        } catch {
            console.error('Firestore를 초기화할 수 없습니다');
            db = null;
        }
    }
}
export { db };
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();

// FCM — 브라우저 지원 시에만 초기화 (동적 import로 번들 최적화)
let _messaging = null;
let _messagingInit = false;

export async function getMessagingInstance() {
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
