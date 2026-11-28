/**
 * 에뮬레이터 테스트 헬퍼
 *
 * - clientFor(user): 지정한 사용자로 로그인한 것처럼 동작하는 클라이언트 SDK(Firestore·Storage).
 *   connect*Emulator 의 mockUserToken 으로 ID 토큰 클레임을 흉내 낸다 — 보안 규칙 검증용.
 * - Admin SDK(firebase-admin)는 규칙을 우회하므로 시드 데이터 작성·결과 확인에 쓴다.
 */
import { deleteApp, initializeApp, type FirebaseApp } from "firebase/app";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { getStorage as getAdminStorage } from "firebase-admin/storage";

export const PROJECT_ID = "demo-bockdoli";
export const BUCKET = `${PROJECT_ID}.appspot.com`;
export const SYSTEM_ADMIN_EMAIL = "ehsheh@gmail.com";

export interface TestUser {
    uid: string;
    email?: string;
    emailVerified?: boolean;
    /** custom claim role (예: superAdmin) */
    role?: string;
    /** 로그인 제공자 — 익명이면 "anonymous" */
    provider?: "google.com" | "anonymous" | "password";
}

function hostPort(envName: string): { host: string; port: number } {
    const value = process.env[envName];
    if (!value) throw new Error(`${envName} 환경변수가 없습니다.`);
    const idx = value.lastIndexOf(":");
    return { host: value.slice(0, idx), port: Number(value.slice(idx + 1)) };
}

const clientApps: FirebaseApp[] = [];
let clientSeq = 0;

/** user가 null이면 비로그인 클라이언트 */
export function clientFor(user: TestUser | null): { db: Firestore; storage: FirebaseStorage } {
    const app = initializeApp(
        { projectId: PROJECT_ID, apiKey: "demo-api-key", storageBucket: BUCKET },
        `client-${++clientSeq}`
    );
    clientApps.push(app);

    const db = getFirestore(app);
    const storage = getStorage(app);
    const fs = hostPort("FIRESTORE_EMULATOR_HOST");
    const st = hostPort("FIREBASE_STORAGE_EMULATOR_HOST");

    if (user) {
        const mockUserToken = {
            sub: user.uid,
            user_id: user.uid,
            ...(user.email ? { email: user.email, email_verified: user.emailVerified ?? true } : {}),
            ...(user.role ? { role: user.role } : {}),
            firebase: { sign_in_provider: user.provider ?? "google.com", identities: {} },
        };
        connectFirestoreEmulator(db, fs.host, fs.port, { mockUserToken });
        connectStorageEmulator(storage, st.host, st.port, { mockUserToken });
    } else {
        connectFirestoreEmulator(db, fs.host, fs.port);
        connectStorageEmulator(storage, st.host, st.port);
    }
    return { db, storage };
}

export async function cleanupClients(): Promise<void> {
    await Promise.all(clientApps.splice(0).map((app) => deleteApp(app)));
}

/** Firestore·Auth·Storage 에뮬레이터 데이터를 모두 지운다 */
export async function clearEmulators(): Promise<void> {
    const fs = process.env.FIRESTORE_EMULATOR_HOST;
    const auth = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const results = await Promise.all([
        fetch(`http://${fs}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" }),
        fetch(`http://${auth}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: "DELETE" }),
    ]);
    for (const res of results) {
        if (!res.ok) throw new Error(`에뮬레이터 초기화 실패: ${res.status} ${res.url}`);
    }
    await getAdminStorage().bucket().deleteFiles({ force: true });
}

/** 보안 규칙에 의해 거부돼야 하는 작업 */
export async function expectDenied(promise: Promise<unknown>): Promise<void> {
    await expect(promise).rejects.toMatchObject({
        code: expect.stringMatching(/permission-denied|storage\/unauthorized/),
    });
}

/** 보안 규칙이 허용해야 하는 작업 (실패 시 원래 오류를 그대로 보여 준다) */
export async function expectAllowed<T>(promise: Promise<T>): Promise<T> {
    return await promise;
}

/** Callable의 HttpsError 코드 확인 */
export async function expectHttpsError(promise: Promise<unknown>, code: string): Promise<void> {
    await expect(promise).rejects.toMatchObject({ code });
}
