/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, createContext, useContext, type ReactNode } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { handleRedirectResult } from '../lib/auth';
import type { AuthContextType, UserData } from '../types';

const SYSTEM_ADMIN_EMAIL = 'ehsheh@gmail.com';

const AuthContext = createContext<AuthContextType | null>(null);




export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<FirebaseUser | null>(null);
    const [userData, setUserData] = useState<UserData | null>(null);
    const [orgDeleted, setOrgDeleted] = useState(false);
    const [loading, setLoading] = useState(true);

    /* eslint-disable react-hooks/exhaustive-deps */
    useEffect(() => {
        // 10초 안에 로딩이 끝나지 않으면 강제 해제
        const timeout = setTimeout(() => {
            if (loading) {
                console.debug('로딩 타임아웃 - Firestore 연결이 느려 로딩을 강제 해제합니다');
                setLoading(false);
            }
        }, 10000);

        // Redirect 로그인 복귀 시 에러 확인 (정상 인증은 onAuthStateChanged가 처리)
        handleRedirectResult().catch((err) => {
            console.error('Redirect 로그인 에러:', err);
        });

        let unsubscribeUser: (() => void) | null = null;
        let unsubscribeOrg: (() => void) | null = null;
        // Firestore 지연 로딩 중에 인증 상태가 또 바뀔 수 있다.
        // 세대 번호로 낡은 구독 설정을 폐기한다.
        let generation = 0;
        let disposed = false;

        /**
         * 로그인 사용자에게만 Firestore(약 529KB)를 로드해 구독을 건다.
         * 비로그인·익명 사용자는 이 경로를 타지 않으므로 랜딩·로그인 화면에서는
         * Firestore를 아예 내려받지 않는다.
         */
        const subscribeUserDoc = async (firebaseUser: FirebaseUser, myGen: number) => {
            let doc, onSnapshot, setDoc, serverTimestamp, db;
            try {
                const [fs, dbMod] = await Promise.all([
                    import('firebase/firestore'),
                    import('../lib/firebaseDb'),
                ]);
                ({ doc, onSnapshot, setDoc, serverTimestamp } = fs);
                ({ db } = dbMod);
            } catch (err) {
                console.error('Firestore 로드 실패:', err);
                if (!disposed && myGen === generation) setLoading(false);
                return;
            }
            // 로딩 중 로그아웃·재로그인·언마운트가 발생했으면 구독하지 않는다
            if (disposed || myGen !== generation) return;

            // 사용자 문서를 실시간 감시 (삭제 시 즉시 감지)
            unsubscribeUser = onSnapshot(
                    doc(db, 'users', firebaseUser.uid),
                    (docSnap) => {
                        if (docSnap.exists()) {
                            const data = { id: docSnap.id, ...docSnap.data() } as UserData;
                            setUserData(data);

                            // 기관 상태 실시간 감시 (soft delete 감지)
                            if (data.organizationId && data.role !== 'superAdmin') {
                                if (unsubscribeOrg) unsubscribeOrg();
                                unsubscribeOrg = onSnapshot(
                                    doc(db, 'organizations', data.organizationId),
                                    (orgSnap) => {
                                        if (orgSnap.exists()) {
                                            setOrgDeleted(orgSnap.data().status === 'deleted');
                                        } else {
                                            setOrgDeleted(true);
                                        }
                                    },
                                    (err) => {
                                        console.error('기관 상태 감시 실패:', err);
                                    }
                                );
                            }
                        } else {
                            // 사용자 문서가 없거나 삭제됨
                            // 시스템 관리자 이메일이면 자동으로 users 문서 생성
                            if (firebaseUser.email === SYSTEM_ADMIN_EMAIL) {
                                setDoc(doc(db, 'users', firebaseUser.uid), {
                                    email: firebaseUser.email,
                                    name: firebaseUser.displayName || '시스템 관리자',
                                    photoURL: firebaseUser.photoURL || null,
                                    role: 'superAdmin',
                                    createdAt: serverTimestamp(),
                                }, { merge: true }).catch(err => console.error('시스템 관리자 문서 자동 생성 실패:', err));
                                // onSnapshot이 새 문서를 감지하므로 별도 setState 불필요
                            } else {
                                setUserData(null);
                                setOrgDeleted(false);
                            }
                        }
                        setLoading(false);
                    },
                    (err) => {
                        console.error('사용자 데이터 실시간 감시 실패:', err);
                        setUserData(null);
                        setLoading(false);
                    }
                );
        };

        const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
            // 이전 리스너 해제
            if (unsubscribeUser) { unsubscribeUser(); unsubscribeUser = null; }
            if (unsubscribeOrg) { unsubscribeOrg(); unsubscribeOrg = null; }
            const myGen = ++generation;

            // 익명 사용자는 OrgApplicationPage의 Storage 업로드 용도로만 사용되며,
            // 앱 라우팅에서는 비로그인으로 취급한다.
            if (firebaseUser && !firebaseUser.isAnonymous) {
                setUser(firebaseUser);
                void subscribeUserDoc(firebaseUser, myGen);
            } else {
                setUser(null);
                setUserData(null);
                setOrgDeleted(false);
                setLoading(false);
            }
        });

        return () => {
            disposed = true;
            clearTimeout(timeout);
            unsubscribeAuth();
            if (unsubscribeUser) unsubscribeUser();
            if (unsubscribeOrg) unsubscribeOrg();
        };
    }, []);
    /* eslint-enable react-hooks/exhaustive-deps */

    const refreshUserData = async () => {
        // onSnapshot이 자동으로 처리하므로 수동 새로고침 불필요
        // 호환성을 위해 빈 함수 유지
    };

    const isSuperAdmin = user?.email === SYSTEM_ADMIN_EMAIL ||
        userData?.role === 'superAdmin';


    const value: AuthContextType = {
        user,
        userData,
        loading,
        isSuperAdmin,
        orgDeleted,
        refreshUserData,
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth는 AuthProvider 내부에서 사용해야 합니다');
    }
    return context;
}

