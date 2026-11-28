import { useState, useEffect, useRef, type FormEvent } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { logout } from '../../lib/auth';
import { INVITE_CODE_LENGTH, PENDING_INVITE_CODE_KEY } from '../../lib/constants';
import { APP_CHECK_FAILED_MESSAGE, getErrorCode } from '../../lib/errors';

/** 초대 코드 검증·역할 결정은 서버(joinOrganization Callable)가 수행 */
async function callJoinOrganization(inviteCode: string) {
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const functions = getFunctions(undefined, 'asia-northeast3');
    // 서버가 consumeAppCheckToken으로 토큰을 1회 소비하므로 매 호출마다 1회용 토큰을 발급받는다
    const join = httpsCallable<{ inviteCode: string }, { role: string; organizationId: string }>(
        functions, 'joinOrganization', { limitedUseAppCheckTokens: true },
    );
    const { data } = await join({ inviteCode: inviteCode.toUpperCase() });
    return data;
}

function getJoinErrorMessage(err: unknown): string {
    const errCode = getErrorCode(err);
    if (errCode.includes('not-found') || errCode.includes('invalid-argument')) {
        return '유효하지 않은 초대 코드입니다.';
    }
    if (errCode.includes('already-exists')) {
        return '이미 기관에 소속된 계정입니다.';
    }
    // 이 화면은 Google 로그인 사용자만 진입하므로 unauthenticated는 App Check 거부
    if (errCode === 'functions/unauthenticated') {
        return APP_CHECK_FAILED_MESSAGE;
    }
    return '오류가 발생했습니다. 다시 시도해주세요.';
}

export default function InviteCodePage() {
    const { user, refreshUserData } = useAuth();
    const [code, setCode] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const autoJoinAttempted = useRef(false);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (code.length !== INVITE_CODE_LENGTH) {
            setError(`${INVITE_CODE_LENGTH}자리 초대 코드를 입력해주세요.`);
            return;
        }

        // 익명 사용자 가입 차단
        if (user?.isAnonymous) {
            setError('Google 계정으로 로그인 후 다시 시도해주세요.');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const data = await callJoinOrganization(code);

            // 첫 번째 가입자(관리자)에게 안내 플래그 저장
            if (data.role === 'admin') {
                sessionStorage.setItem('bockdoli_admin_welcome', 'true');
            }

            await refreshUserData();
        } catch (err: unknown) {
            setError(getJoinErrorMessage(err));
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // ── 초대 링크 자동 가입: sessionStorage에 코드가 있으면 자동 실행 ──
    useEffect(() => {
        const pendingCode = sessionStorage.getItem(PENDING_INVITE_CODE_KEY);
        if (!user || !pendingCode || autoJoinAttempted.current || user.isAnonymous) return;
        autoJoinAttempted.current = true;
        sessionStorage.removeItem(PENDING_INVITE_CODE_KEY);

        setCode(pendingCode);
        // 자동 가입 실행
        (async () => {
            setLoading(true);
            setError('');
            try {
                const data = await callJoinOrganization(pendingCode);
                if (data.role === 'admin') {
                    sessionStorage.setItem('bockdoli_admin_welcome', 'true');
                }
                await refreshUserData();
            } catch (err: unknown) {
                setError(getJoinErrorMessage(err));
                console.error(err);
            } finally {
                setLoading(false);
            }
        })();
    }, [user, refreshUserData]);

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-linear-to-br from-surface-50 to-primary-50 dark:from-surface-950 dark:to-surface-900 px-4">
            <div className="w-full max-w-sm animate-scale-in">
                <div className="text-center mb-8">
                    <div className="w-16 h-16 mx-auto mb-4 bg-primary-100 dark:bg-primary-900/40 rounded-2xl flex items-center justify-center">
                        <svg className="w-8 h-8 text-primary-600 dark:text-primary-400" aria-hidden="true" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25z" />
                        </svg>
                    </div>
                    <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 mb-1">초대 코드 입력</h1>
                    <p className="text-sm text-surface-500 dark:text-surface-400">
                        기관에서 받은 {INVITE_CODE_LENGTH}자리 코드를 입력하세요
                    </p>
                </div>

                <div className="glass-card p-6">
                    <div className="flex items-center gap-3 mb-6 pb-4 border-b border-surface-100 dark:border-surface-700">
                        <img
                            src={user?.photoURL || ''}
                            alt=""
                            className="w-10 h-10 rounded-full bg-surface-200 dark:bg-surface-700"
                        />
                        <div>
                            <p className="text-sm font-medium text-surface-800 dark:text-surface-200">{user?.displayName}</p>
                            <p className="text-xs text-surface-500 dark:text-surface-400">{user?.email}</p>
                        </div>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label htmlFor="invite-code" className="label">초대 코드</label>
                            <input
                                id="invite-code"
                                type="text"
                                autoComplete="off"
                                aria-invalid={error ? true : undefined}
                                aria-describedby={error ? 'invite-code-error' : undefined}
                                value={code}
                                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, INVITE_CODE_LENGTH))}
                                className="input text-center text-xl tracking-[0.2em] font-mono uppercase"
                                placeholder={'_'.repeat(INVITE_CODE_LENGTH)}
                                maxLength={INVITE_CODE_LENGTH}
                                autoFocus
                            />
                        </div>

                        {error && (
                            <p id="invite-code-error" role="alert" className="text-sm text-red-500 dark:text-red-400 animate-slide-down">{error}</p>
                        )}

                        <button
                            type="submit"
                            disabled={loading || code.length !== INVITE_CODE_LENGTH}
                            className="btn-primary w-full"
                        >
                            {loading ? (
                                <>
                                    <div className="w-4 h-4 spinner" />
                                    확인 중...
                                </>
                            ) : '기관 참여하기'}
                        </button>
                    </form>

                    <div className="mt-4 pt-4 border-t border-surface-100 dark:border-surface-700 space-y-2">
                        <button
                            onClick={() => navigate('/apply')}
                            className="btn-ghost w-full text-sm"
                        >
                            새 기관 등록 신청하기
                        </button>
                        <button
                            onClick={logout}
                            className="btn-ghost w-full text-sm text-surface-400 hover:text-red-500"
                        >
                            로그아웃
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
