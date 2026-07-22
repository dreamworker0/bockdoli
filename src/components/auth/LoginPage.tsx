import { useState } from 'react';
import { signInWithGoogle } from '../../lib/auth';
import useForceLightMode from '../../hooks/useForceLightMode';
import { PENDING_INVITE_CODE_KEY } from '../../lib/constants';

export default function LoginPage() {
    useForceLightMode();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const hasPendingCode = !!sessionStorage.getItem(PENDING_INVITE_CODE_KEY);

    const handleGoogleLogin = async () => {
        setLoading(true);
        setError('');
        try {
            await signInWithGoogle();
        } catch (err: any) {
            setError('로그인에 실패했습니다. 다시 시도해주세요.');
            console.error('Google 로그인 실패:', err.code, err.message, err);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-primary-600 via-primary-700 to-primary-900 px-4">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary-400/20 rounded-full blur-3xl" />
                <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-primary-300/10 rounded-full blur-3xl" />
                <div className="absolute top-1/3 left-1/4 w-64 h-64 bg-accent-400/10 rounded-full blur-3xl" />
            </div>

            <div className="relative w-full max-w-sm animate-scale-in">
                <div className="text-center mb-8">
                    <div className="w-20 h-20 mx-auto mb-4 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20">
                        <span className="text-4xl">🗓️</span>
                    </div>
                    <h1 className="text-3xl font-bold text-white mb-2">복돌이</h1>
                    <p className="text-primary-200 text-sm">기관 관리를 더 쉽고 스마트하게</p>
                </div>

                <div className="glass-card p-6 space-y-6">
                    <div className="text-center">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200 mb-1">시작하기</h2>
                        <p className="text-sm text-surface-500 dark:text-surface-400">Google 계정으로 로그인하세요</p>
                    </div>
                    {hasPendingCode && (
                        <div className="bg-primary-50 border border-primary-200 rounded-xl px-4 py-3 text-sm text-primary-700 animate-slide-down">
                            🎉 초대받으셨군요! 로그인하면 바로 기관에 가입됩니다.
                        </div>
                    )}
                    {error && (
                        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600 animate-slide-down">
                            {error}
                        </div>
                    )}
                    <button
                        onClick={handleGoogleLogin}
                        disabled={loading}
                        className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-600 rounded-xl font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-50 hover:shadow-md transition-all duration-200 disabled:opacity-50 active:scale-[0.98]"
                    >
                        {loading ? (
                            <div className="w-5 h-5 spinner" />
                        ) : (
                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                            </svg>
                        )}
                        {loading ? '로그인 중...' : 'Google로 로그인'}
                    </button>
                </div>

                <p className="text-center text-primary-200/80 text-xs mt-6 space-x-2">
                    <a href="/terms" className="hover:text-white underline underline-offset-2 transition-colors">이용약관</a>
                    <span className="text-primary-300/40">|</span>
                    <a href="/privacy" className="hover:text-white underline underline-offset-2 transition-colors">개인정보 처리방침</a>
                </p>

                <p className="text-center text-primary-300/60 text-xs mt-2">
                    © 2026 복돌이. All rights reserved.
                </p>
            </div>
        </div>
    );
}

