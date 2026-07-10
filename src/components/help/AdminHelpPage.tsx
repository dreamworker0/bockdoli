/**
 * AdminHelpPage — 기관관리자용 사용 설명서
 * 복돌이 앱의 모든 관리자 기능에 대한 가이드
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

/* ── 섹션 타입 ───────────────────── */
interface HelpSection {
    id: string;
    icon: React.ReactNode;
    title: string;
    content: React.ReactNode;
}

/* ── 아이콘 컴포넌트 ───────────────── */
const Icon = ({ d }: { d: string }) => (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
);

/* ── 키 포인트 블록 ────────────────── */
function Tip({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex gap-2 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 mt-3">
            <span className="text-blue-500 flex-shrink-0 mt-0.5">💡</span>
            <p className="text-sm text-blue-700 dark:text-blue-300">{children}</p>
        </div>
    );
}

function Warning({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex gap-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mt-3">
            <span className="text-amber-500 flex-shrink-0 mt-0.5">⚠️</span>
            <p className="text-sm text-amber-700 dark:text-amber-300">{children}</p>
        </div>
    );
}

/* ── 단계 블록 ─────────────────────── */
function Steps({ items }: { items: string[] }) {
    return (
        <ol className="space-y-2 mt-3">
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

/* ── 메인 컴포넌트 ─────────────────── */
export default function AdminHelpPage() {
    const navigate = useNavigate();
    const [openId, setOpenId] = useState<string | null>('start');

    const toggle = (id: string) => setOpenId(prev => (prev === id ? null : id));

    const sections: HelpSection[] = [
        {
            id: 'start',
            icon: <Icon d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />,
            title: '시작하기',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>복돌이는 사회복지시설의 교대근무 스케줄을 관리하는 웹앱입니다.</p>
                    <Steps items={[
                        '기관 신청: 로그인 후 기관명, 주소, 비영리 증빙서류를 제출합니다.',
                        '승인 대기: 슈퍼관리자가 서류를 확인하고 승인합니다.',
                        '초기 설정: 승인 후 설정 페이지에서 근로 기본 설정(직군, 주 기산점, 주휴일, 근로시간제 등)을 완료합니다.',
                        '팀 생성: 팀 관리에서 첫 번째 팀을 만듭니다.',
                    ]} />
                    <Tip>기관 설정은 나중에 언제든지 변경할 수 있어요.</Tip>
                </div>
            ),
        },
        {
            id: 'team',
            icon: <Icon d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />,
            title: '팀 관리',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p><strong>팀 생성 마법사</strong>를 통해 3단계로 팀을 만들 수 있습니다.</p>
                    <Steps items={[
                        '팀 정보: 팀 이름과 유형을 설정합니다.',
                        '직원 배정: 기존 직원을 팀에 배정하거나 새 직원을 추가합니다.',
                        '패턴 생성: AI로 자동 생성하거나 수동으로 근무패턴을 설정합니다.',
                    ]} />
                    <p>팀 카드에서 패턴 주기(LCM)를 확인할 수 있습니다.</p>
                    <Warning>한 팀에 최대 15명까지 소속할 수 있으며, 직원은 한 팀에만 소속됩니다.</Warning>
                </div>
            ),
        },
        {
            id: 'shift-types',
            icon: <Icon d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />,
            title: '근무종류 정의',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>각 팀마다 독립적으로 근무종류를 정의할 수 있습니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-1">
                        <p><strong>설정 항목:</strong></p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li>코드 (1~2글자): 주, 야, 조, 만, 비, 휴 등</li>
                            <li>출퇴근 시각: 자동으로 실근로시간 계산</li>
                            <li>휴게시간: 법정 기준 자동 계산 (수동 조정 가능)</li>
                            <li>야간근로: 22:00~06:00 구간 자동 계산</li>
                        </ul>
                    </div>
                    <Tip>「비」(비번)는 근로시간 0h, 「휴」(유급휴가)는 8h로 자동 처리됩니다.</Tip>
                </div>
            ),
        },
        {
            id: 'pattern',
            icon: <Icon d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25a2.25 2.25 0 0 1-2.25-2.25v-2.25Z" />,
            title: '근무패턴',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>근무패턴은 직원들의 근무 순서를 정의합니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-2">
                        <p><strong>패턴 유형:</strong></p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li><strong>공통형</strong>: 전 직원이 동일 패턴을 순환합니다.</li>
                            <li><strong>개별형</strong>: 직원별로 개별 패턴을 지정합니다.</li>
                        </ul>
                    </div>
                    <div className="bg-primary-50 dark:bg-primary-900/20 rounded-lg p-3 space-y-2 border border-primary-200 dark:border-primary-800">
                        <p className="font-semibold text-primary-700 dark:text-primary-300">⭐ AI 패턴 생성</p>
                        <p>자연어로 요구사항을 입력하면 AI(Gemini)가 최적 패턴을 생성합니다.</p>
                        <div className="bg-white dark:bg-surface-900 rounded p-2 text-xs font-mono">
                            예: "5인조 주야 2교대, 야간 최소 2명, 주당 40시간"
                        </div>
                        <ul className="list-disc list-inside space-y-1 ml-2 text-xs">
                            <li>특정 직원 배치 지정: "김종원은 야간 고정"</li>
                            <li>이전 대화 맥락 유지 (세션 내 대화형)</li>
                            <li>고정 행(fixedRows) 자동 처리</li>
                        </ul>
                    </div>
                    <Tip>AI가 생성한 패턴도 수동으로 미세 조정할 수 있어요.</Tip>
                </div>
            ),
        },
        {
            id: 'roster',
            icon: <Icon d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />,
            title: '월간 근무표',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>패턴을 기반으로 월간 근무표가 자동 생성됩니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-2">
                        <p><strong>주요 기능:</strong></p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li><strong>주기 근무표 생성</strong>: 패턴 주기(LCM)만큼 자동 순환</li>
                            <li><strong>공휴일 자동 조정</strong>: 공휴일에 맞게 근무 자동 변경</li>
                            <li><strong>수동 변경</strong>: 셀 클릭으로 개별 근무 교환/변경</li>
                            <li><strong>원본 비교</strong>: 변경 전후 차이(diff) 표시</li>
                            <li><strong>시간 Override</strong>: 특정 일자의 출퇴근/휴게/실근로시간 수동 조정</li>
                        </ul>
                    </div>
                    <Warning>수동 변경 시 주 52시간 초과, S1 변화 등 변경 영향이 팝업으로 표시됩니다.</Warning>
                </div>
            ),
        },
        {
            id: 'integrated',
            icon: <Icon d="M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 0 1-1.125-1.125M3.375 19.5h7.5c.621 0 1.125-.504 1.125-1.125m-9.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-7.5A1.125 1.125 0 0 1 12 18.375m9.75-12.75c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125m19.5 0v1.5c0 .621-.504 1.125-1.125 1.125M2.25 5.625v1.5c0 .621.504 1.125 1.125 1.125m0 0h17.25m-17.25 0h7.5c.621 0 1.125.504 1.125 1.125M3.375 8.25c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m17.25-3.75h-7.5c-.621 0-1.125.504-1.125 1.125m8.625-1.125c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125M12 10.875v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 10.875c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125M13.125 12h7.5m-7.5 0c-.621 0-1.125.504-1.125 1.125M20.625 12c.621 0 1.125.504 1.125 1.125v1.5c0 .621-.504 1.125-1.125 1.125m-17.25 0h7.5M12 14.625v-1.5m0 1.5c0 .621-.504 1.125-1.125 1.125M12 14.625c0 .621.504 1.125 1.125 1.125m-2.25 0c.621 0 1.125.504 1.125 1.125m0 0v1.5c0 .621-.504 1.125-1.125 1.125M3.375 15.75h7.5" />,
            title: '통합 근무표',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>여러 팀의 근무표를 한눈에 확인할 수 있습니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-1">
                        <p><strong>4가지 뷰:</strong></p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li><strong>가로형</strong>: 날짜가 가로로 배치</li>
                            <li><strong>세로형 (피벗)</strong>: 날짜가 세로로 배치</li>
                            <li><strong>가산수당</strong>: S1/S2/S3 시수 및 금액 표시</li>
                            <li><strong>캘린더뷰</strong>: 달력 형태로 배치 확인</li>
                        </ul>
                    </div>
                    <Tip>최대 26팀까지 지원하며, 인쇄 시 벽에 붙여놓기에 적합합니다.</Tip>
                </div>
            ),
        },
        {
            id: 'settlement',
            icon: <Icon d="M15.75 15.75V18m-7.5-6.75h.008v.008H8.25v-.008Zm0 2.25h.008v.008H8.25V13.5Zm0 2.25h.008v.008H8.25v-.008Zm0 2.25h.008v.008H8.25V18Zm2.498-6.75h.007v.008h-.007v-.008Zm0 2.25h.007v.008h-.007V13.5Zm0 2.25h.007v.008h-.007v-.008Zm0 2.25h.007v.008h-.007V18Zm2.504-6.75h.008v.008h-.008v-.008Zm0 2.25h.008v.008h-.008V13.5Zm0 2.25h.008v.008h-.008v-.008Zm0 2.25h.008v.008h-.008V18Zm2.498-6.75h.008v.008h-.008v-.008Zm0 2.25h.008v.008h-.008V13.5ZM8.25 6h7.5v2.25h-7.5V6ZM12 2.25c-1.892 0-3.758.11-5.593.322C5.307 2.7 4.5 3.65 4.5 4.757V19.5a2.25 2.25 0 0 0 2.25 2.25h10.5a2.25 2.25 0 0 0 2.25-2.25V4.757c0-1.108-.806-2.057-1.907-2.185A48.507 48.507 0 0 0 12 2.25Z" />,
            title: '정산 (가산수당)',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>근로시간 분석기에서 가산수당을 자동으로 계산합니다.</p>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse mt-2">
                            <thead>
                                <tr className="bg-surface-100 dark:bg-surface-700">
                                    <th className="border border-surface-200 dark:border-surface-600 px-2 py-1.5 text-left">항목</th>
                                    <th className="border border-surface-200 dark:border-surface-600 px-2 py-1.5 text-left">설명</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">연장근로(a)</td><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">주 40h 초과분</td></tr>
                                <tr><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">야간근로(b)</td><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">22:00~06:00 구간</td></tr>
                                <tr><td className="border border-surface-200 dark:border-surface-600 px-2 py-1 font-semibold">S1</td><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">a + b/3</td></tr>
                                <tr><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">휴일근로(c,d)</td><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">8h 이내 / 초과 구분</td></tr>
                                <tr><td className="border border-surface-200 dark:border-surface-600 px-2 py-1 font-semibold">S2</td><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">c + d×4/3</td></tr>
                                <tr><td className="border border-surface-200 dark:border-surface-600 px-2 py-1 font-bold">S3</td><td className="border border-surface-200 dark:border-surface-600 px-2 py-1">S1 + S2 (가산수당 합계)</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <Tip>설정에서 통상시급을 입력하면 금액(원)도 함께 표시됩니다.</Tip>
                </div>
            ),
        },
        {
            id: 'forms',
            icon: <Icon d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Zm-3 0h.008v.008H15V10.5Z" />,
            title: '서식 출력',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>브라우저의 인쇄 기능(Ctrl+P)으로 서식을 출력합니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-1">
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li><strong>서식1 — 초과근무 명령서</strong>: 시간대 자동 채움</li>
                            <li><strong>표1 — 일일 근로시간 확인표</strong></li>
                            <li><strong>표2 — 일일 근로시간 확인표 (실종료)</strong></li>
                            <li><strong>서식2 — 월간 근로시간 정산표</strong></li>
                            <li><strong>서식3~5 — 연장/야간/휴일 사전합의서</strong></li>
                            <li><strong>통합 근무표</strong> 인쇄</li>
                        </ul>
                    </div>
                    <Tip>결재선(직위 목록)은 설정에서 커스텀할 수 있으며, 서식에 자동 반영됩니다.</Tip>
                </div>
            ),
        },
        {
            id: 'requests',
            icon: <Icon d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25ZM6.75 12h.008v.008H6.75V12Zm0 3h.008v.008H6.75V15Zm0 3h.008v.008H6.75V18Z" />,
            title: '직원 요청 관리',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>직원이 보낸 연장근로/근무변경 요청을 승인하거나 반려합니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-2">
                        <p><strong>연장근로 신청:</strong></p>
                        <p className="ml-2">직원 → 신청 → 관리자 승인 → 근무표 자동 반영</p>
                        <p className="mt-2"><strong>근무 교대 요청:</strong></p>
                        <p className="ml-2">직원A → 요청 → 대상자 동의 → 관리자 최종 승인 → 양쪽 근무표 반영</p>
                    </div>
                    <Tip>승인 시 근무표에 자동 반영되며, 푸시 알림이 발송됩니다.</Tip>
                </div>
            ),
        },
        {
            id: 'optimizer',
            icon: <Icon d="M3.75 3v11.25A2.25 2.25 0 0 0 6 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0 1 18 16.5h-2.25m-7.5 0h7.5m-7.5 0-1 3m8.5-3 1 3m0 0 .5 1.5m-.5-1.5h-9.5m0 0-.5 1.5m.75-9 3-3 2.148 2.148A12.061 12.061 0 0 1 16.5 7.605" />,
            title: '연장근로 최적화',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <p>목표 S1(가산수당 시수)을 설정하면, 최적의 연장근로를 자동 추천합니다.</p>
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-2">
                        <p><strong>2가지 전략:</strong></p>
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li><strong>균등 분배</strong>: 여러 날에 1~3시간씩 고르게</li>
                            <li><strong>집중 배분</strong>: S1 기여도 높은 날에 집중</li>
                        </ul>
                    </div>
                    <p>주 52시간 한도, 일 12시간 제한을 자동으로 준수합니다.</p>
                </div>
            ),
        },
        {
            id: 'settings',
            icon: <Icon d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />,
            title: '설정',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-2">
                        <p><strong>기관 정보</strong>: 관리자 이메일, 전화번호 수정</p>
                        <p><strong>기관 설정 (7종)</strong>: 직군, 주 기산점, 주휴일, 근로시간제, 유급휴가포함, 전월이월, 법정시간계산</p>
                        <p><strong>통상시급</strong>: 가산수당 금액 계산 기준</p>
                        <p><strong>결재선</strong>: 서식 결재란에 표시할 직책 목록 (추가/삭제/순서변경)</p>
                        <p><strong>공휴일 관리</strong>: 법정 공휴일 자동 동기화 + 커스텀 휴일 추가</p>
                    </div>
                    <Warning>기관명, 주소는 슈퍼관리자만 수정할 수 있습니다.</Warning>
                </div>
            ),
        },
        {
            id: 'employees',
            icon: <Icon d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />,
            title: '직원 관리',
            content: (
                <div className="space-y-3 text-sm text-surface-600 dark:text-surface-400">
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-3 space-y-2">
                        <ul className="list-disc list-inside space-y-1 ml-2">
                            <li><strong>직원 등록/수정/삭제</strong>: 이름, 이메일, 소속팀 관리</li>
                            <li><strong>엑셀 일괄 가져오기</strong>: xlsx 파일로 직원 목록 한번에 등록</li>
                            <li><strong>사용자 초대</strong>: 초대코드 생성 → 직원에게 전달</li>
                            <li><strong>직원↔사용자 연결</strong>: 이메일로 자동 연결</li>
                        </ul>
                    </div>
                    <Tip>직원(근무표 데이터)과 사용자(로그인 계정)는 별도 관리되며, 이메일로 자동 연결됩니다.</Tip>
                    <Warning>퇴사 시 삭제 대신 비활성화(active: false) 처리하면 과거 근무표가 유지됩니다.</Warning>
                </div>
            ),
        },
    ];

    return (
        <div className="animate-fade-in">
            <div className="w-full max-w-2xl mx-auto">
                {/* 헤더 */}
                <button
                    onClick={() => navigate('/admin/settings')}
                    className="flex items-center gap-1.5 text-sm text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:hover:text-surface-300 mb-4 transition-colors"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                    </svg>
                    돌아가기
                </button>

                <div className="mb-6">
                    <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                        <span className="text-primary-500">📘</span>
                        관리자 사용 설명서
                    </h1>
                    <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">복돌이 기관관리자를 위한 기능 안내</p>
                </div>

                {/* 아코디언 섹션 */}
                <div className="space-y-2">
                    {sections.map(section => (
                        <div key={section.id} className="bg-white dark:bg-surface-800 rounded-xl shadow-soft overflow-hidden">
                            <button
                                onClick={() => toggle(section.id)}
                                className="w-full flex items-center gap-3 p-4 hover:bg-surface-50 dark:hover:bg-surface-700/50 transition-colors"
                            >
                                <span className="text-primary-500 flex-shrink-0">{section.icon}</span>
                                <span className="font-semibold text-surface-900 dark:text-surface-100 flex-1 text-left">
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
                        궁금한 점이 있으면 설정 → 개발자에게 의견남기기를 이용해주세요.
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
