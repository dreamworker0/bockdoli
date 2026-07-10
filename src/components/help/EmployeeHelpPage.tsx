/**
 * EmployeeHelpPage — 직원용 사용 설명서
 * 모바일 최적화, 간결한 안내
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

/* ── 타입 ─────────────────────────── */
interface HelpSection {
    id: string;
    emoji: string;
    title: string;
    content: React.ReactNode;
}

/* ── 단계 블록 ─────────────────────── */
function Steps({ items }: { items: string[] }) {
    return (
        <ol className="space-y-2 mt-2">
            {items.map((item, i) => (
                <li key={i} className="flex gap-3 items-start">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 text-xs font-bold flex items-center justify-center mt-0.5">
                        {i + 1}
                    </span>
                    <span className="text-sm text-surface-600 dark:text-surface-400">{item}</span>
                </li>
            ))}
        </ol>
    );
}

function Tip({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex gap-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 mt-3">
            <span className="text-blue-500 flex-shrink-0 mt-0.5">💡</span>
            <p className="text-sm text-blue-700 dark:text-blue-300">{children}</p>
        </div>
    );
}

/* ── 메인 컴포넌트 ─────────────────── */
export default function EmployeeHelpPage() {
    const navigate = useNavigate();
    const [openId, setOpenId] = useState<string | null>('start');

    const toggle = (id: string) => setOpenId(prev => (prev === id ? null : id));

    const sections: HelpSection[] = [
        {
            id: 'start',
            emoji: '🚀',
            title: '시작하기',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>관리자가 보내준 <strong>초대코드</strong>로 기관에 가입합니다.</p>
                    <Steps items={[
                        'Google 계정으로 로그인합니다.',
                        '초대코드를 입력합니다.',
                        '기관에 소속되면 자동으로 직원 화면으로 이동합니다.',
                    ]} />
                    <Tip>초대코드는 기관 관리자에게 받을 수 있어요.</Tip>
                </div>
            ),
        },
        {
            id: 'dashboard',
            emoji: '🏠',
            title: '대시보드',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>앱을 열면 가장 먼저 보이는 화면입니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-1.5">
                        <p>📌 <strong>오늘의 근무</strong> — 오늘 근무 코드와 시간</p>
                        <p>📅 <strong>이번 주 근무</strong> — 주간 근무 일정 한눈에</p>
                        <p>⏰ <strong>다음 근무 카운트다운</strong> — 다음 출근까지 남은 시간</p>
                        <p>📊 <strong>근무시간 요약</strong> — 이번 달 누적 근로시간</p>
                    </div>
                </div>
            ),
        },
        {
            id: 'schedule',
            emoji: '📅',
            title: '내 근무 일정',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p><strong>월간 캘린더</strong>에서 내 근무를 확인할 수 있습니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-1.5">
                        <p>• 각 날짜에 근무 코드(주, 야, 비, 휴 등)가 색상으로 표시됩니다.</p>
                        <p>• 날짜를 탭하면 상세 시간(출퇴근, 실근로, 야간)을 볼 수 있습니다.</p>
                        <p>• <strong>S1 게이지</strong>로 이번 주 가산수당 시수를 확인할 수 있습니다.</p>
                    </div>
                    <Tip>좌우 스와이프로 이전/다음 달을 이동할 수 있어요.</Tip>
                </div>
            ),
        },
        {
            id: 'team-schedule',
            emoji: '👥',
            title: '팀 근무표',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>같은 팀 동료들의 근무를 한눈에 확인할 수 있습니다.</p>
                    <p>근무 교대를 요청하기 전에 동료의 일정을 미리 확인해보세요.</p>
                </div>
            ),
        },
        {
            id: 'overtime',
            emoji: '⏱️',
            title: '연장근로 신청',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>추가 근무가 필요할 때 연장근로를 신청합니다.</p>
                    <Steps items={[
                        '날짜를 선택합니다.',
                        '연장근로 시간을 입력합니다.',
                        '사유를 작성합니다.',
                        '신청을 제출합니다.',
                    ]} />
                    <p className="text-xs text-surface-400 mt-2">관리자가 승인하면 근무표에 자동 반영되고, 알림을 받게 됩니다.</p>
                </div>
            ),
        },
        {
            id: 'shift-change',
            emoji: '🔄',
            title: '근무변경 요청',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>근무를 교대하거나 변경이 필요할 때 요청합니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-2">
                        <p><strong>근무 교대 흐름:</strong></p>
                        <div className="flex items-center gap-2 flex-wrap text-xs">
                            <span className="bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 px-2 py-1 rounded">내가 요청</span>
                            <span className="text-surface-400">→</span>
                            <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-2 py-1 rounded">동료 동의</span>
                            <span className="text-surface-400">→</span>
                            <span className="bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 px-2 py-1 rounded">관리자 승인</span>
                        </div>
                    </div>
                    <Tip>교대 요청은 대상 동료의 동의가 먼저 필요합니다.</Tip>
                </div>
            ),
        },
        {
            id: 'summary',
            emoji: '💰',
            title: '월별 수당 요약',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>이번 달 나의 근로시간과 가산수당(S1/S2/S3)을 확인합니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-1.5">
                        <p>• <strong>연장근로</strong>: 주 40시간 초과 근무</p>
                        <p>• <strong>야간근로</strong>: 밤 10시~아침 6시 근무</p>
                        <p>• <strong>S1</strong>: 연장 + 야간/3 (가산수당 시수)</p>
                    </div>
                </div>
            ),
        },
        {
            id: 'settings',
            emoji: '⚙️',
            title: '설정 (더보기)',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-1.5">
                        <p>🔔 <strong>알림</strong> — 푸시 알림 활성화/비활성화</p>
                        <p>🌙 <strong>다크 모드</strong> — 어두운 화면 전환</p>
                        <p>🔤 <strong>글자 크기</strong> — 작게/보통/크게</p>
                        <p>🚪 <strong>기관 나가기</strong> — 기관에서 탈퇴 (주의: 복구 불가)</p>
                    </div>
                </div>
            ),
        },
    ];

    return (
        <div className="animate-fade-in">
            <div className="w-full max-w-lg mx-auto">
                {/* 헤더 */}
                <button
                    onClick={() => navigate('/employee/more')}
                    className="flex items-center gap-1.5 text-sm text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:hover:text-surface-300 mb-4 transition-colors"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                    </svg>
                    돌아가기
                </button>

                <div className="mb-6">
                    <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                        <span className="text-primary-500">📗</span>
                        사용 설명서
                    </h1>
                    <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">복돌이 앱 사용 안내</p>
                </div>

                {/* 아코디언 섹션 */}
                <div className="space-y-2">
                    {sections.map(section => (
                        <div key={section.id} className="bg-white dark:bg-surface-800 rounded-xl shadow-soft overflow-hidden">
                            <button
                                onClick={() => toggle(section.id)}
                                className="w-full flex items-center gap-3 p-4 hover:bg-surface-50 dark:hover:bg-surface-700/50 transition-colors"
                            >
                                <span className="text-lg flex-shrink-0">{section.emoji}</span>
                                <span className="font-semibold text-surface-900 dark:text-surface-100 flex-1 text-left text-[15px]">
                                    {section.title}
                                </span>
                                <svg
                                    className={`w-5 h-5 text-surface-400 transition-transform duration-200 ${openId === section.id ? 'rotate-180' : ''}`}
                                    fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                                </svg>
                            </button>
                            {openId === section.id && (
                                <div className="px-4 pb-4 pt-0 border-t border-surface-100 dark:border-surface-700">
                                    <div className="pt-3">{section.content}</div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {/* 하단 */}
                <div className="text-center mt-8 space-y-2">
                    <p className="text-xs text-surface-400 dark:text-surface-500">
                        궁금한 점이 있으면 더보기 → 개발자에게 의견남기기를 이용해주세요.
                    </p>
                    <p className="text-xs text-surface-300 dark:text-surface-600">
                        마지막 업데이트: 2026년 3월
                    </p>
                </div>

                <div className="h-8" />
            </div>
        </div>
    );
}
