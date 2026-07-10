import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { getSharedLink } from '../../lib/firestore/sharedLinks';
import { getRoster } from '../../lib/firestore';
import useHolidays from '../../hooks/useHolidays';
import type { MonthlyRoster } from '../../types';

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

export default function SharedRosterView() {
    const { token } = useParams<{ token: string }>();
    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [, setTeamName] = useState('');
    const [year, setYear] = useState(0);
    const [month, setMonth] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const { getMonthDays } = useHolidays(year || new Date().getFullYear());
    const holidayDays = new Set(year ? getMonthDays(month) : []);

    useEffect(() => {
        if (!token) { setError('잘못된 링크입니다.'); setLoading(false); return; }

        (async () => {
            try {
                const link = await getSharedLink(token);
                if (!link) { setError('존재하지 않거나 만료된 링크입니다.'); return; }
                setYear(link.year);
                setMonth(link.month);

                const r = await getRoster(link.orgId, link.teamId, link.year, link.month);
                if (!r) { setError('근무표 데이터가 없습니다.'); return; }
                setRoster(r);
                setTeamName(link.teamId); // 팀 이름이 없으면 ID 표시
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

    if (error) {
        return (
            <div className="min-h-screen bg-surface-50 dark:bg-surface-950 flex items-center justify-center p-4">
                <div className="glass-card p-8 text-center max-w-sm">
                    <div className="text-4xl mb-3">🔗</div>
                    <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-2">공유 근무표</h2>
                    <p className="text-surface-500 dark:text-surface-400">{error}</p>
                </div>
            </div>
        );
    }

    const daysInMonth = new Date(year, month, 0).getDate();

    return (
        <div className="min-h-screen bg-surface-50 dark:bg-surface-950 p-4 md:p-8">
            <div className="max-w-7xl mx-auto space-y-4">
                <div className="text-center">
                    <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">
                        {year}년 {month}월 근무표
                    </h1>
                    <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">읽기전용 공유 링크</p>
                </div>

                {roster && (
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
                                {roster.employees.map(emp => (
                                    <tr key={emp.employeeId} className="hover:bg-surface-50 dark:hover:bg-surface-800/30">
                                        <td className="px-2 py-1.5 font-medium text-surface-900 dark:text-surface-100 sticky left-0 bg-white dark:bg-surface-900 whitespace-nowrap">
                                            {emp.employeeName}
                                        </td>
                                        {emp.days.map((cell, dayIdx) => (
                                            <td key={dayIdx} className="px-1 py-1.5 text-center">
                                                <span className={`font-bold ${cell.code ? 'text-surface-900 dark:text-surface-100' : 'text-surface-300 dark:text-surface-600'}`}>
                                                    {cell.code || '·'}
                                                </span>
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <p className="text-xs text-center text-surface-400 dark:text-surface-500">
                    복돌이 — 근무표 관리 시스템
                </p>
            </div>
        </div>
    );
}
