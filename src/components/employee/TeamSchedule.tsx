import { useState, useEffect } from 'react';
import useEmployeeIdentity from '../../hooks/useEmployeeIdentity';
import { getRoster } from '../../lib/firestore';
import useHolidays from '../../hooks/useHolidays';
import { getShiftTextColor } from '../../lib/shiftColorUtils';
import type { MonthlyRoster } from '../../types';

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

export default function TeamSchedule() {
    const { orgId, teamId, employeeId } = useEmployeeIdentity();

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [loading, setLoading] = useState(true);

    const { getMonthDays } = useHolidays(year);
    const holidayDays = new Set(getMonthDays(month));

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
        if (!orgId || !teamId) { setLoading(false); return; }
         
        setLoading(true);
        getRoster(orgId, teamId, year, month)
            .then(setRoster)
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [orgId, teamId, year, month]);

    const goMonth = (delta: number) => {
        let m = month + delta;
        let y = year;
        if (m < 1) { m = 12; y--; }
        if (m > 12) { m = 1; y++; }
        setYear(y);
        setMonth(m);
    };

    const daysInMonth = new Date(year, month, 0).getDate();

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="space-y-4 max-w-md mx-auto">
            {/* 헤더 */}
            <div className="flex items-center justify-between">
                <button onClick={() => goMonth(-1)} className="btn-icon" aria-label="이전 달">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
                </button>
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                    팀 근무표 — {year}년 {month}월
                </h2>
                <button onClick={() => goMonth(1)} className="btn-icon" aria-label="다음 달">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                </button>
            </div>

            {!roster ? (
                <div className="glass-card p-8 text-center">
                    <div className="text-4xl mb-3">👥</div>
                    <p className="text-surface-500 dark:text-surface-400">이번 달 팀 근무표가 없습니다.</p>
                </div>
            ) : (
                <div className="glass-card overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="bg-surface-50 dark:bg-surface-800">
                                <th className="px-2 py-2 text-center font-medium text-surface-600 dark:text-surface-300 sticky left-0 bg-surface-50 dark:bg-surface-800 min-w-[40px]">일</th>
                                {roster.employees.map(emp => (
                                    <th key={emp.employeeId} className={`px-2 py-2 text-center font-medium whitespace-nowrap ${emp.employeeId === employeeId ? 'text-primary-500' : 'text-surface-600 dark:text-surface-300'}`}>
                                        {emp.employeeName}
                                        {emp.employeeId === employeeId && <span className="ml-0.5 text-[9px]">나</span>}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                            {Array.from({ length: daysInMonth }, (_, i) => {
                                const day = i + 1;
                                const dow = new Date(year, month - 1, day).getDay();
                                const isHoliday = holidayDays.has(day) || dow === 0;
                                const isSat = dow === 6;
                                return (
                                    <tr key={i} className="hover:bg-surface-50 dark:hover:bg-surface-800/30" style={isSat ? { borderBottom: '3px solid rgb(156 163 175)' } : undefined}>
                                        <td className={`px-2 py-1.5 text-center font-medium sticky left-0 bg-white dark:bg-surface-900 whitespace-nowrap ${isHoliday ? 'text-red-500' : isSat ? 'text-blue-500' : 'text-surface-500 dark:text-surface-400'}`}>
                                            <span>{day}</span>
                                            <span className="ml-1 text-[9px]">{WEEK_LABELS[dow]}</span>
                                        </td>
                                        {roster.employees.map(emp => {
                                            const code = emp.days[i]?.code || '';
                                            return (
                                                <td key={emp.employeeId} className={`px-1 py-1.5 text-center ${emp.employeeId === employeeId ? 'bg-primary-50/30 dark:bg-primary-900/10' : ''}`}>
                                                    <span className={`font-bold ${code ? getShiftTextColor(code) : 'text-surface-300 dark:text-surface-600'}`}>
                                                        {code || '·'}
                                                    </span>
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
