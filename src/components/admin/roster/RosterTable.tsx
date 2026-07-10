import type { MonthlyRoster, ValidationResult } from '../../../types';

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

interface RosterTableProps {
    roster: MonthlyRoster;
    daysInMonth: number;
    holidayDays: Set<number>;
    shiftCodes: string[];
    /** 셀별 경고 매핑: `${empIdx}-${dayIdx}` → ValidationResult[] */
    cellWarnings: Map<string, ValidationResult[]>;
    /** 직원별 경고 (주차별 경고 등 dayIndex 없는 것) */
    empWarnings: Map<number, ValidationResult[]>;
    getDayOfWeek: (day: number) => number;
    onEditCell: (empIdx: number, dayIdx: number, code: string) => void;
    onCellDoubleClick: (empIdx: number, dayIdx: number) => void;
}

export default function RosterTable({
    roster,
    daysInMonth,
    holidayDays,
    shiftCodes,
    cellWarnings,
    empWarnings,
    getDayOfWeek,
    onEditCell,
    onCellDoubleClick,
}: RosterTableProps) {
    return (
        <div className="glass-card overflow-x-auto">
            <table className="w-full text-xs border-collapse">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="px-2 py-2 text-left font-medium text-surface-600 dark:text-surface-300 sticky left-0 bg-surface-50 dark:bg-surface-800 z-10 min-w-[80px] border-r border-surface-200 dark:border-surface-700">
                            직원
                        </th>
                        {Array.from({ length: daysInMonth }, (_, i) => {
                            const day = i + 1;
                            const dow = getDayOfWeek(day);
                            const isHoliday = holidayDays.has(day);
                            const isSunday = dow === 0;
                            const isSaturday = dow === 6;
                            return (
                                <th
                                    key={day}
                                    className={`px-0.5 py-1 text-center min-w-[36px] border-r border-surface-100 dark:border-surface-800 ${isHoliday || isSunday ? 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400' : isSaturday ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : 'text-surface-600 dark:text-surface-300'}`}
                                >
                                    <div className="font-bold">{day}</div>
                                    <div className="text-[10px] font-normal">{WEEK_LABELS[dow]}</div>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                    {roster.employees.map((emp, empIdx) => {
                        const empWarnList = empWarnings.get(empIdx) || [];
                        const hasEmpError = empWarnList.some(w => w.level === 'error');
                        const hasEmpWarning = empWarnList.some(w => w.level === 'warning');
                        return (
                            <tr key={emp.employeeId} className="hover:bg-surface-50 dark:hover:bg-surface-800/30">
                                <td
                                    className="px-2 py-1.5 font-medium text-surface-900 dark:text-surface-100 sticky left-0 bg-white dark:bg-surface-900 z-10 border-r border-surface-200 dark:border-surface-700 whitespace-nowrap"
                                    title={empWarnList.length > 0 ? empWarnList.map(w => w.message).join('\n') : undefined}
                                >
                                    <span className="flex items-center gap-1">
                                        {emp.employeeName}
                                        {hasEmpError && <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />}
                                        {!hasEmpError && hasEmpWarning && <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />}
                                    </span>
                                </td>
                                {emp.days.map((cell, dayIdx) => {
                                    const isChanged = cell.isManuallyChanged;
                                    const day = dayIdx + 1;
                                    const dow = getDayOfWeek(day);
                                    const isHoliday = holidayDays.has(day);
                                    const isSunday = dow === 0;
                                    const isSaturday = dow === 6;
                                    const hasOverride = !!roster.hourOverrides?.[emp.employeeId]?.[dayIdx];
                                    const warns = cellWarnings.get(`${empIdx}-${dayIdx}`) || [];
                                    const hasError = warns.some(w => w.level === 'error');
                                    const hasWarning = warns.some(w => w.level === 'warning');
                                    const warnTitle = warns.length > 0 ? warns.map(w => `${w.level === 'error' ? '⚠️' : '⚡'} ${w.message}`).join('\n') : undefined;
                                    return (
                                        <td
                                            key={dayIdx}
                                            className={`px-0 py-0.5 text-center border-r border-surface-100 dark:border-surface-800 relative ${hasOverride ? 'bg-purple-50 dark:bg-purple-900/20' : isHoliday || isSunday ? 'bg-red-50/50 dark:bg-red-900/10' : isSaturday ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''}`}
                                            onDoubleClick={() => onCellDoubleClick(empIdx, dayIdx)}
                                            title={warnTitle}
                                        >
                                            <select
                                                value={cell.code}
                                                onChange={e => onEditCell(empIdx, dayIdx, e.target.value)}
                                                className={`w-9 text-center py-1 rounded text-xs font-bold border-0 cursor-pointer transition-colors dark:bg-surface-900 ${isChanged ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300' : cell.code ? 'bg-transparent text-surface-800 dark:text-surface-200' : 'bg-transparent text-surface-300'}`}
                                            >
                                                <option value="" className="bg-white dark:bg-surface-800 text-surface-900 dark:text-surface-100">-</option>
                                                {shiftCodes.map(c => (
                                                    <option key={c} value={c} className="bg-white dark:bg-surface-800 text-surface-900 dark:text-surface-100">{c}</option>
                                                ))}
                                            </select>
                                            {hasOverride && (
                                                <div className="h-1 w-full bg-purple-400 dark:bg-purple-500 rounded-b" />
                                            )}
                                            {hasError && (
                                                <div className="absolute top-0 right-0 w-2 h-2 rounded-full bg-red-500" />
                                            )}
                                            {!hasError && hasWarning && (
                                                <div className="absolute top-0 right-0 w-2 h-2 rounded-full bg-amber-500" />
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
