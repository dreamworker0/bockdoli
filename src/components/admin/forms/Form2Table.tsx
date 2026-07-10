import type { SettlementResult } from '../../../lib/settlementCalc';
import type { MonthlyRoster } from '../../../types';

// ── 서식2: 월간 근로시간 정산표 ──
export default function Form2Table({ roster, settlements }: { roster: MonthlyRoster; settlements: Map<string, SettlementResult> }) {
    return (
        <div className="glass-card overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="px-3 py-2 text-left font-medium">직원</th>
                        <th className="px-3 py-2 text-right font-medium">총근로(h)</th>
                        <th className="px-3 py-2 text-right font-medium">근무일</th>
                        <th className="px-3 py-2 text-right font-medium">연장(a)</th>
                        <th className="px-3 py-2 text-right font-medium">야간(b)</th>
                        <th className="px-3 py-2 text-right font-medium font-bold">S1</th>
                        <th className="px-3 py-2 text-right font-medium">휴일≤8h(c)</th>
                        <th className="px-3 py-2 text-right font-medium">{'휴일>8h(d)'}</th>
                        <th className="px-3 py-2 text-right font-medium">S2</th>
                        <th className="px-3 py-2 text-right font-medium font-bold">S3</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                    {roster.employees.map(emp => {
                        const s = settlements.get(emp.employeeId);
                        if (!s) return null;
                        const p = s.premiumPay;
                        return (
                            <tr key={emp.employeeId}>
                                <td className="px-3 py-2 font-medium">{emp.employeeName}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{s.totalWorkHours.toFixed(1)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{s.totalWorkDays}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{p.overtime.toFixed(1)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{p.nightWork.toFixed(1)}</td>
                                <td className="px-3 py-2 text-right tabular-nums font-bold text-primary-600 dark:text-primary-400">{p.s1.toFixed(1)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{p.holidayUnder8.toFixed(1)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{p.holidayOver8.toFixed(1)}</td>
                                <td className="px-3 py-2 text-right tabular-nums">{p.s2.toFixed(1)}</td>
                                <td className="px-3 py-2 text-right tabular-nums font-bold">{p.s3.toFixed(1)}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
