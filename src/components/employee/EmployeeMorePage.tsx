/**
 * EmployeeMorePage — 직원 화면 "더보기" 페이지
 * 개인 설정, 앱 정보, 기관 관리 기능을 한곳에 모은 설정 허브
 */
import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { useConfirm } from '../../hooks/useConfirm';
import { logout } from '../../lib/auth';
import { leaveOrganization } from '../../lib/firestore';
import useNotification from '../../hooks/useNotification';
import FeedbackForm from '../common/FeedbackForm';

/* ── 다크 모드 유틸 ─────────────────── */
function getDarkMode(): boolean {
    const stored = localStorage.getItem('bockdoli-dark');
    if (stored !== null) return stored === 'true';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}
function setDarkMode(on: boolean) {
    localStorage.setItem('bockdoli-dark', String(on));
    document.documentElement.classList.toggle('dark', on);
}

/* ── 글자 크기 유틸 ─────────────────── */
type FontSize = 'small' | 'medium' | 'large';
const FONT_SIZE_MAP: Record<FontSize, string> = { small: '15px', medium: '16px', large: '17px' };
const FONT_SIZE_LABEL: Record<FontSize, string> = { small: '작게', medium: '보통', large: '크게' };

function getFontSize(): FontSize {
    return (localStorage.getItem('bockdoli-font-size') as FontSize) || 'medium';
}
function applyFontSize(size: FontSize) {
    localStorage.setItem('bockdoli-font-size', size);
    document.documentElement.style.fontSize = FONT_SIZE_MAP[size];
}

/* ── 메인 컴포넌트 ─────────────────── */
export default function EmployeeMorePage() {
    const { user, userData } = useAuth();
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const { permission, requestPermission, isSupported } = useNotification();

    const [dark, setDark] = useState(getDarkMode);
    const [fontSize, setFontSize] = useState<FontSize>(getFontSize);
    const [showFeedback, setShowFeedback] = useState(false);

    // 초기 글자 크기 적용
    useEffect(() => { applyFontSize(fontSize); }, [fontSize]);

    const handleToggleDark = () => {
        const next = !dark;
        setDark(next);
        setDarkMode(next);
    };

    const handleFontSize = (size: FontSize) => {
        setFontSize(size);
        applyFontSize(size);
    };

    const handleLeaveOrg = async () => {
        if (!user) return;
        const ok = await confirm({
            title: '기관 나가기',
            message: '정말 기관을 나가시겠습니까?\n모든 근무 데이터가 삭제되며 복구할 수 없습니다.',
            confirmColor: 'danger',
            confirmText: '나가기',
        });
        if (!ok) return;
        try {
            await leaveOrganization(user.uid);
            showToast('기관에서 나갔습니다.', 'success');
        } catch (err: any) {
            showToast(err.message || '오류가 발생했습니다.', 'error');
        }
    };

    return (
        <div className="max-w-lg mx-auto space-y-4 animate-fade-in">
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">더보기</h1>

            {/* ── 프로필 & 로그아웃 ── */}
            <section className="glass-card p-5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center text-lg font-bold text-primary-700 dark:text-primary-300 flex-shrink-0">
                            {user?.photoURL ? (
                                <img src={user.photoURL} alt="" className="w-11 h-11 rounded-full object-cover" />
                            ) : (
                                (user?.displayName || user?.email || '?')[0].toUpperCase()
                            )}
                        </div>
                        <div className="min-w-0">
                            <p className="font-semibold text-surface-900 dark:text-surface-100 truncate">
                                {user?.displayName || '사용자'}
                            </p>
                            <p className="text-sm text-surface-500 dark:text-surface-400 truncate">{user?.email}</p>
                        </div>
                    </div>
                    <button
                        onClick={logout}
                        className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 px-3 py-1.5 rounded-lg transition-colors font-medium flex-shrink-0"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
                        </svg>
                        로그아웃
                    </button>
                </div>
            </section>

            {/* ── 메뉴 리스트 ── */}
            <section className="glass-card divide-y divide-surface-100 dark:divide-surface-700">
                {/* 사용 설명서 */}
                <button
                    onClick={() => { window.location.href = '/employee/help'; }}
                    className="w-full flex items-center gap-4 px-5 py-4 hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors"
                >
                    <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
                        <svg className="w-5 h-5 text-blue-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25" />
                        </svg>
                    </div>
                    <span className="text-sm font-medium text-surface-900 dark:text-surface-100 flex-1 text-left">사용 설명서</span>
                    <svg className="w-4 h-4 text-surface-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                </button>

                {/* 개발자에게 의견남기기 */}
                <button
                    onClick={() => setShowFeedback(true)}
                    className="w-full flex items-center gap-4 px-5 py-4 hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors"
                >
                    <div className="w-9 h-9 rounded-full bg-purple-50 dark:bg-purple-900/30 flex items-center justify-center flex-shrink-0">
                        <svg className="w-5 h-5 text-purple-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
                        </svg>
                    </div>
                    <span className="text-sm font-medium text-surface-900 dark:text-surface-100 flex-1 text-left">개발자에게 의견남기기</span>
                    <svg className="w-4 h-4 text-surface-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                </button>
            </section>

            {/* ── 설정 ── */}
            <section className="glass-card divide-y divide-surface-100 dark:divide-surface-700">
                {/* 알림 */}
                <div className="flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-4">
                        <div className="w-9 h-9 rounded-full bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center flex-shrink-0">
                            <svg className="w-5 h-5 text-amber-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
                            </svg>
                        </div>
                        <span className="text-sm font-medium text-surface-900 dark:text-surface-100">알림</span>
                    </div>
                    {!isSupported ? (
                        <span className="text-xs text-surface-400">미지원</span>
                    ) : permission === 'granted' ? (
                        <span className="badge-success text-xs">활성화</span>
                    ) : (
                        <button onClick={requestPermission} className="btn-primary text-xs px-3 py-1">활성화</button>
                    )}
                </div>

                {/* 다크 모드 */}
                <div className="flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-4">
                        <div className="w-9 h-9 rounded-full bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center flex-shrink-0">
                            <svg className="w-5 h-5 text-indigo-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
                            </svg>
                        </div>
                        <span className="text-sm font-medium text-surface-900 dark:text-surface-100">다크 모드</span>
                    </div>
                    <button
                        onClick={handleToggleDark}
                        className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors duration-300 ${dark ? 'bg-primary-600' : 'bg-surface-200 dark:bg-surface-600'}`}
                    >
                        <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform duration-300 ${dark ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                </div>

                {/* 글자 크기 */}
                <div className="flex items-center justify-between px-5 py-4">
                    <div className="flex items-center gap-4">
                        <div className="w-9 h-9 rounded-full bg-teal-50 dark:bg-teal-900/30 flex items-center justify-center flex-shrink-0">
                            <svg className="w-5 h-5 text-teal-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M12 17.25h8.25" />
                            </svg>
                        </div>
                        <span className="text-sm font-medium text-surface-900 dark:text-surface-100">글자 크기</span>
                    </div>
                    <div className="flex rounded-lg overflow-hidden border border-surface-200 dark:border-surface-600">
                        {(['small', 'medium', 'large'] as FontSize[]).map(size => (
                            <button
                                key={size}
                                onClick={() => handleFontSize(size)}
                                className={`px-3 py-1 text-xs font-medium transition-colors ${fontSize === size
                                    ? 'bg-primary-600 text-white'
                                    : 'bg-white dark:bg-surface-800 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-700'
                                    }`}
                            >
                                {FONT_SIZE_LABEL[size]}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── 기관 나가기 ── */}
            {userData?.organizationId && (
                <section className="glass-card">
                    <button
                        onClick={handleLeaveOrg}
                        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-red-50/50 dark:hover:bg-red-900/10 transition-colors"
                    >
                        <div className="w-9 h-9 rounded-full bg-red-50 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                            <svg className="w-5 h-5 text-red-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0 3 3m-3-3h12.75" />
                            </svg>
                        </div>
                        <span className="text-sm font-medium text-red-500">기관 나가기</span>
                    </button>
                </section>
            )}

            {/* ── 제작자 정보 ── */}
            <div className="text-center py-4 space-y-1">
                <p className="text-xs text-surface-400 dark:text-surface-500 flex items-center justify-center gap-1.5">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5" />
                    </svg>
                    제작자: 김종원 · ehsheh@gmail.com
                </p>
            </div>

            {/* ── 하단 여백 ── */}
            <div className="h-4" />

            {/* 피드백 모달 */}
            {showFeedback && <FeedbackForm onClose={() => setShowFeedback(false)} />}
        </div>
    );
}
