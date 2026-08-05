import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Timestamp } from 'firebase/firestore';
import { getSharedLink } from '../../lib/firestore/sharedLinks';
import type { SharedLink } from '../../lib/firestore/sharedLinks';
import useHolidays from '../../hooks/useHolidays';

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

export default function SharedRosterView() {
    const { token } = useParams<{ token: string }>();
    const [link, setLink] = useState<SharedLink | null>(null);
    // 토큰 부재는 렌더 시점에 이미 확정된 조건이므로 effect에서 setState하지 않고
    // 초기값으로 표현한다 (react-hooks/set-state-in-effect 회피)
    const [loading, setLoading] = useState(!!token);
    const [error, setError] = useState(token ? '' : '잘못된 링크입니다.');

    const { getMonthDays } = useHolidays(link?.year ?? new Date().getFullYear());
    const holidayDays = new Set(link ? getMonthDays(link.month) : []);

    useEffect(() => {
        if (!token) return; // 에러·로딩 상태는 위 초기값에서 이미 처리됨

        (async () => {
            try {
                const l = await getSharedLink(token);
                if (!l) { setError('존재하지 않거나 만료된 링크입니다.'); return; }
                if (!l.roster?.length) { setError('근무표 데이터가 없습니다.'); return; }
                setLink(l);
            } catch {
                setError('데이터를 불러올 수 없습니다.');
            } finally {
                setLoading(false);
            }
        })();
    }, [token]);

    if (loading) {
        return (
            <div className="min-h-screen bg-surface-50 dark:bg-surface-950 flex items-center justify-center">
                <div className="w-10 h-10 spinner" />
            </div>
        );
    }

    if (error || !link) {
        return (
            <div className="min-h-screen bg-surface-50 dark:bg-surface-950 flex items-center justify-center p-4">
                <div className="glass-card p-8 text-center max-w-sm">
                    <div className="text-4xl mb-3">🔗</div>
                    <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-2">공유 근무표</h2>
                    <p className="text-surface-500 dark:text-surface-400">{error || '잘못된 링크입니다.'}</p>
                </div>
            </div>
        );
    }

    const { year, month, teamName, roster } = link;
    const daysInMonth = new Date(year, month, 0).getDate();
    const createdDate = link.createdAt instanceof Timestamp ? link.createdAt.toDate() : null;

    return (
        <div className="min-h-screen bg-surface-50 dark:bg-surface-950 p-4 md:p-8">
            <div className="max-w-7xl mx-auto space-y-4">
                <div className="text-center">
                    <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">
                        {teamName ? `${teamName} · ` : ''}{year}년 {month}월 근무표
                    </h1>
                    <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">
                        읽기전용 공유 링크
                        {createdDate ? ` · ${createdDate.getMonth() + 1}월 ${createdDate.getDate()}일 기준` : ''}
                        {' — 이후 변경사항은 반영되지 않습니다'}
                    </p>
                </div>

                <div className="glass-card overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="bg-surface-50 dark:bg-surface-800">
                                <th className="px-2 py-2 text-left font-medium sticky left-0 bg-surface-50 dark:bg-surface-800 min-w-[60px]">이름</th>
                                {Array.from({ length: daysInMonth }, (_, i) => {
                                    const day = i + 1;
                                    const dow = new Date(year, month - 1, day).getDay();
                                    const isHoliday = holidayDays.has(day) || dow === 0;
                                    const isSat = dow === 6;
                                    return (
                                        <th key={i} className={`px-1 py-2 text-center font-medium min-w-[30px] ${isHoliday ? 'text-red-500' : isSat ? 'text-blue-500' : 'text-surface-500 dark:text-surface-400'}`}>
                                            <div>{day}</div>
                                            <div className="text-[9px]">{WEEK_LABELS[dow]}</div>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                            {roster.map((emp, empIdx) => (
                                <tr key={empIdx} className="hover:bg-surface-50 dark:hover:bg-surface-800/30">
                                    <td className="px-2 py-1.5 font-medium text-surface-900 dark:text-surface-100 sticky left-0 bg-white dark:bg-surface-900 whitespace-nowrap">
                                        {emp.employeeName}
                                    </td>
                                    {/* 헤더(daysInMonth)와 열 수를 맞춰 스냅샷 길이 이상치에도 정렬 유지 */}
                                    {Array.from({ length: daysInMonth }, (_, dayIdx) => {
                                        const code = emp.days[dayIdx]?.code ?? '';
                                        return (
                                            <td key={dayIdx} className="px-1 py-1.5 text-center">
                                                <span className={`font-bold ${code ? 'text-surface-900 dark:text-surface-100' : 'text-surface-300 dark:text-surface-600'}`}>
                                                    {code || '·'}
                                                </span>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <p className="text-xs text-center text-surface-400 dark:text-surface-500">
                    복돌이 — 근무표 관리 시스템
                </p>
            </div>
        </div>
    );
}
