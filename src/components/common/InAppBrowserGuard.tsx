/**
 * InAppBrowserGuard
 *
 * 카카오톡 등 인앱 브라우저 감지 시
 * 앱 전체 대신 외부 브라우저 유도 화면을 표시한다.
 * main.tsx 최상위에 배치하여 모든 라우트를 감싼다.
 */
import { useState, type ReactNode } from 'react';
import { isInAppBrowser, openInExternalBrowser, copyUrlToClipboard } from '../../lib/inAppBrowser';

interface Props {
    children: ReactNode;
}

export default function InAppBrowserGuard({ children }: Props) {
    const [copied, setCopied] = useState(false);

    // 인앱 브라우저가 아니면 앱을 정상 렌더링
    if (!isInAppBrowser()) return <>{children}</>;

    const handleOpenExternal = () => {
        openInExternalBrowser();
    };

    const handleCopyUrl = async () => {
        const ok = await copyUrlToClipboard();
        if (ok) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-primary-600 via-primary-700 to-primary-900 px-4">
            {/* 배경 장식 */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary-400/20 rounded-full blur-3xl" />
                <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-primary-300/10 rounded-full blur-3xl" />
            </div>

            <div className="relative w-full max-w-sm animate-scale-in">
                {/* 앱 로고 */}
                <div className="text-center mb-8">
                    <div className="w-20 h-20 mx-auto mb-4 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20">
                        <span className="text-4xl">🗓️</span>
                    </div>
                    <h1 className="text-3xl font-bold text-white mb-2">복돌이</h1>
                    <p className="text-primary-200 text-sm">기관 관리를 더 쉽고 스마트하게</p>
                </div>

                {/* 안내 카드 */}
                <div className="glass-card p-6 space-y-5">
                    <div className="text-center">
                        <div className="w-14 h-14 mx-auto mb-3 bg-amber-100 dark:bg-amber-900/40 rounded-full flex items-center justify-center">
                            <svg className="w-7 h-7 text-amber-600" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
                            </svg>
                        </div>
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200 mb-1">외부 브라우저에서 열어주세요</h2>
                        <p className="text-sm text-surface-500 dark:text-surface-400 leading-relaxed">
                            현재 앱 내부 브라우저에서는<br />
                            일부 기능이 정상 작동하지 않습니다.
                        </p>
                    </div>

                    {/* 외부 브라우저 열기 */}
                    <button
                        onClick={handleOpenExternal}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-primary-600 text-white rounded-xl font-medium hover:bg-primary-700 transition-all duration-200 active:scale-[0.98] shadow-lg"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                        </svg>
                        외부 브라우저에서 열기
                    </button>

                    {/* URL 복사 */}
                    <button
                        onClick={handleCopyUrl}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-600 rounded-xl font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-700 hover:shadow-md transition-all duration-200 active:scale-[0.98]"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m0 0a2.625 2.625 0 1 1 5.25 0" />
                        </svg>
                        {copied ? '✅ 복사 완료!' : 'URL 복사하기'}
                    </button>

                    {/* 안내 */}
                    <p className="text-xs text-surface-400 text-center leading-relaxed">
                        복사한 URL을 Chrome 또는 Safari에<br />붙여넣어 접속해주세요.
                    </p>
                </div>

                {/* 하단 링크 */}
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
