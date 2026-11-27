/**
 * LandingPage — 서비스 소개 (비로그인 첫 화면)
 */
import { useNavigate } from 'react-router-dom';
import useForceLightMode from '../../hooks/useForceLightMode';

const FEATURES = [
    {
        icon: '🤖',
        title: 'AI 근무패턴 생성',
        desc: '자연어로 요구사항을 설명하면 AI가 최적의 교대근무 패턴을 자동으로 생성합니다.',
    },
    {
        icon: '📋',
        title: '월간 근무표 자동생성',
        desc: '패턴 입력만으로 월간 근무표가 자동 생성되고, 공휴일도 자동으로 반영됩니다.',
    },
    {
        icon: '⏱️',
        title: '가산수당 자동계산',
        desc: '연장·야간·휴일 근로시간과 가산수당(S1/S2/S3)을 정확하게 자동 계산합니다.',
    },
    {
        icon: '📱',
        title: '직원 모바일 앱',
        desc: '직원은 스마트폰으로 내 근무일정 확인, 연장근로 신청, 근무변경 요청이 가능합니다.',
    },
];

const SUB_FEATURES = [
    { icon: '🏢', label: '다중 기관 지원' },
    { icon: '🔐', label: '역할별 접근제어' },
    { icon: '📊', label: 'Excel 내보내기' },
    { icon: '🖨️', label: '서식 인쇄 출력' },
    { icon: '📴', label: '오프라인 지원' },
    { icon: '🔔', label: '푸시 알림' },
    { icon: '🌙', label: '다크 모드' },
];

export default function LandingPage() {
    useForceLightMode();
    const navigate = useNavigate();

    return (
        <div className="min-h-screen flex flex-col bg-linear-to-br from-primary-600 via-primary-700 to-primary-900 text-white">
            {/* 배경 장식 */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary-400/20 rounded-full blur-3xl" />
                <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-primary-300/10 rounded-full blur-3xl" />
                <div className="absolute top-1/3 left-1/4 w-64 h-64 bg-accent-400/10 rounded-full blur-3xl" />
            </div>

            {/* ─── 히어로 ─── */}
            <header className="relative flex-1 flex flex-col items-center justify-center text-center px-4 py-16 sm:py-24">
                <div className="w-20 h-20 mx-auto mb-6 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20 animate-scale-in" aria-hidden="true">
                    <svg className="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21" />
                    </svg>
                </div>

                <h1 className="text-3xl sm:text-4xl font-bold mb-3 animate-fade-in">복돌이</h1>
                {/* 대비: 배경 primary-600 기준 white 5.2:1, primary-50 4.8:1 (WCAG AA 4.5:1) */}
                <p className="text-white font-medium text-base sm:text-lg max-w-md mb-2 animate-fade-in text-balance">
                    사회복지시설 교대근무 스케줄 관리
                </p>
                <p className="text-primary-50 text-sm max-w-sm mb-8 animate-fade-in text-balance">
                    AI가 만들어주는 교대근무 패턴부터 가산수당 자동계산까지,<br className="hidden sm:inline" />{' '}
                    복잡한 근무표 관리를 쉽고 정확하게.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs sm:max-w-md animate-fade-in">
                    <button
                        onClick={() => navigate('/apply')}
                        className="flex-1 btn bg-white text-primary-700 font-bold hover:bg-primary-50 shadow-lg hover:shadow-xl transition-all"
                    >
                        기관 신청하기
                    </button>
                    <button
                        onClick={() => navigate('/login')}
                        className="flex-1 btn bg-white/10 backdrop-blur-sm text-white border border-white/20 hover:bg-white/20 transition-all"
                    >
                        로그인
                    </button>
                </div>
            </header>

            {/* ─── 주요 기능 ─── */}
            <section className="relative bg-white dark:bg-surface-800 text-surface-900 dark:text-surface-100 px-4 py-16 sm:py-20">
                <div className="max-w-4xl mx-auto">
                    <h2 className="text-2xl font-bold text-center mb-10">주요 기능</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {FEATURES.map((f) => (
                            <div
                                key={f.title}
                                className="bg-surface-50 dark:bg-surface-800 rounded-2xl p-6 text-center hover:shadow-lg transition-shadow"
                            >
                                <div className="text-4xl mb-4">{f.icon}</div>
                                <h3 className="text-lg font-semibold mb-2">{f.title}</h3>
                                <p className="text-sm text-surface-500 dark:text-surface-400 leading-relaxed">{f.desc}</p>
                            </div>
                        ))}
                    </div>

                    {/* 부가 기능 칩 */}
                    <div className="flex flex-wrap justify-center gap-3 mt-10">
                        {SUB_FEATURES.map((s) => (
                            <span
                                key={s.label}
                                className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-50 text-primary-700 rounded-full text-sm font-medium"
                            >
                                {s.icon} {s.label}
                            </span>
                        ))}
                    </div>
                </div>
            </section>

            {/* ─── 대상 안내 ─── */}
            <section className="relative bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100 px-4 py-12 sm:py-16">
                <div className="max-w-2xl mx-auto text-center">
                    <h2 className="text-xl font-bold mb-4">누가 사용할 수 있나요?</h2>
                    <p className="text-surface-600 dark:text-surface-400 text-sm leading-relaxed mb-6">
                        사회복지법인, 사회복지시설, 비영리사단법인·재단법인 등<br />
                        <strong>교대근무를 운영하는 사회복지기관</strong>이라면 신청할 수 있습니다.
                    </p>
                </div>
            </section>

            {/* ─── CTA ─── */}
            <section className="relative bg-primary-800 text-white px-4 py-12 sm:py-16 text-center">
                <h2 className="text-xl font-bold mb-2">지금 바로 시작하세요</h2>
                <p className="text-primary-200 text-sm mb-6">신청부터 승인까지 보통 1~2 영업일이면 완료됩니다.</p>
                <button
                    onClick={() => navigate('/apply')}
                    className="btn bg-white text-primary-700 font-bold hover:bg-primary-50 shadow-lg hover:shadow-xl transition-all"
                >
                    기관 사용 신청하기
                </button>
            </section>

            {/* ─── 푸터 ─── */}
            <footer className="relative bg-primary-900 text-primary-200 text-center text-xs px-4 py-6 space-y-2" role="contentinfo">
                <nav className="space-x-2" aria-label="법적 고지">
                    <a href="/terms" className="hover:text-white underline underline-offset-2 transition-colors">이용약관</a>
                    <span className="text-primary-300/30" aria-hidden="true">|</span>
                    <a href="/privacy" className="hover:text-white underline underline-offset-2 transition-colors">개인정보 처리방침</a>
                </nav>
                <p>© 2026 복돌이. All rights reserved.</p>
            </footer>
        </div>
    );
}
