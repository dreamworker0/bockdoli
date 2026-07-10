import { getCodeHours } from '../../../lib/settlementCalc';
import type { MonthlyRoster, OrgSettings, ShiftType } from '../../../types';

// ── 서식1: 일일 근로시간 확인표 ──
export default function Form1Table({ roster, daysInMonth, shiftMap, settings, holidayDays }: {
    roster: MonthlyRoster; daysInMonth: number; shiftMap: Record<string, ShiftType>; settings: OrgSettings; holidayDays: Set<number>;
}) {
    const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
    return (
        <div className="glass-card overflow-x-auto">
            <table className="w-full text-xs">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="px-2 py-1.5 text-left font-medium sticky left-0 bg-surface-50 dark:bg-surface-800 min-w-[60px]">직원</th>
                        {Array.from({ length: daysInMonth }, (_, i) => {
                            const day = i + 1;
                            const dow = new Date(roster.year, roster.month - 1, day).getDay();
                            const isH = holidayDays.has(day) || dow === 0;
                            return (
                                <th key={i} className={`px-0.5 py-1 text-center min-w-[28px] ${isH ? 'text-red-500' : dow === 6 ? 'text-blue-500' : ''}`}>
                                    <div>{day}</div>
                                    <div className="text-[9px]">{WEEK_LABELS[dow]}</div>
                                </th>
                            );
                        })}
                        <th className="px-2 py-1.5 text-center font-bold">합계</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                    {roster.employees.map(emp => {
                        const codes = emp.days.map(d => d.code || '');
                        const hours = codes.map(c => getCodeHours(c, shiftMap, settings).workHours);
                        const total = hours.reduce((s, h) => s + h, 0);
                        return (
                            <tr key={emp.employeeId}>
                                <td className="px-2 py-1 font-medium sticky left-0 bg-white dark:bg-surface-900">{emp.employeeName}</td>
                                {hours.map((h, i) => (
                                    <td key={i} className="px-0.5 py-1 text-center tabular-nums">{h > 0 ? h.toFixed(1) : ''}</td>
                                ))}
                                <td className="px-2 py-1 text-center font-bold tabular-nums">{total.toFixed(1)}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
