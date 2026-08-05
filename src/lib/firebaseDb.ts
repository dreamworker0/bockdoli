/**
 * Firestore · Storage 인스턴스
 *
 * firebase.ts(app/auth)에서 분리한 이유 — 번들 초기 로딩 최적화.
 * firebase/firestore는 약 529KB로 초기 로딩 최대 항목이다. firebase.ts에 함께
 * 두면 auth만 필요한 모듈(AuthProvider 등)이 import해도 Firestore가 딸려와,
 * 랜딩·로그인 등 Firestore를 쓰지 않는 화면에서도 전량 다운로드된다.
 *
 * ⚠️ 이 모듈을 초기 로딩 경로(main.tsx가 정적으로 끌어오는 모듈)에서 정적
 *    import하면 최적화가 무효화된다. 그런 경우에는 동적 import를 사용한다
 *    (useAuth.tsx 참고). 회귀는 postbuild의 초기 로딩 예산이 잡아준다.
 */
import {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
    memoryLocalCache, getFirestore, type Firestore,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import app from './firebase';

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
        db = getFirestore(app);
    }
}

export { db };
export const storage = getStorage(app);
