import { useState, useEffect, useMemo, Fragment } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import { getRoster, getOrgSettings } from '../../lib/firestore';
import { calculateMonthlySettlement, type SettlementResult } from '../../lib/settlementCalc';
import type { OrgSettings } from '../../types';
import MonthPicker from '../common/MonthPicker';

interface EmployeeSettlement {
    employeeId: string;
    employeeName: string;
    result: SettlementResult;
}

export default function WorkHoursAnalyzer() {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams } = useTeams();

    const [selectedTeamId, setSelectedTeamId] = useState('');
    const teamId = selectedTeamId || teams[0]?.id;

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);

    const { shiftTypes } = useShiftTypes(orgId, teamId);
    const { holidays: allHolidays } = useHolidays(year);
    const holidayDays = useMemo(() => {
        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        return allHolidays
            .filter(h => h.date.startsWith(prefix))
            .map(h => parseInt(h.date.split('-')[2], 10));
    }, [year, month, allHolidays]);

    const [settlements, setSettlements] = useState<EmployeeSettlement[]>([]);
    const [loading, setLoading] = useState(false);
    const [expandedEmp, setExpandedEmp] = useState<string | null>(null);
    const [hourlyWage, setHourlyWage] = useState<number | undefined>(undefined);

    const holidayDaysKey = JSON.stringify(holidayDays);

    useEffect(() => {
        if (!orgId || !teamId || shiftTypes.length === 0) return;
        setLoading(true);

        Promise.all([
            getRoster(orgId, teamId, year, month),
            getOrgSettings(orgId),
        ]).then(([roster, settings]) => {
            if (!roster || !settings) { setSettlements([]); return; }
            setHourlyWage(settings.hourlyWage);

            const results: EmployeeSettlement[] = roster.employees.map(emp => {
                const codes = emp.days.map(d => d.code || '');
                // hourOverrides from roster
                const overrides = roster.hourOverrides?.[emp.employeeId];
                const overrideMap: Record<number, { workHours?: number; nightHours?: number }> = {};
                if (overrides) {
                    for (const [k, v] of Object.entries(overrides)) {
                        overrideMap[Number(k)] = {
                            workHours: v.actualWorkHours,
                            nightHours: v.nightHours,
                        };
                    }
                }

                const result = calculateMonthlySettlement({
                    codes,
                    year,
                    month,
                    shiftTypes,
                    settings: settings as OrgSettings,
                    holidayDays,
                    hourOverrides: Object.keys(overrideMap).length > 0 ? overrideMap : undefined,
                });
                return { employeeId: emp.employeeId, employeeName: emp.employeeName, result };
            });
            setSettlements(results);
        }).catch(console.error)
            .finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orgId, teamId, year, month, shiftTypes, holidayDaysKey]);

    return (
        <div className="space-y-5">
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">근로시간 분석</h1>

            {/* 필터 바 */}
            <div className="glass-card p-4 flex flex-wrap items-end gap-4">
                {teams.length > 1 && (
                    <div>
                        <label className="block text-xs font-medium text-surface-500 mb-1">팀</label>
                        <select value={teamId} onChange={e => setSelectedTeamId(e.target.value)} className="input-field w-36 text-sm">
                            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </div>
                )}
                <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-12"><div className="w-8 h-8 spinner" /></div>
            ) : settlements.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-4xl mb-3">📊</div>
                    <p className="text-surface-500 dark:text-surface-400">해당 월 근무표 데이터가 없습니다.</p>
                </div>
            ) : (
                <>
                    {/* 요약 카드 */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <SumCard label="직원 수" value={settlements.length} unit="명" />
                        <SumCard label="평균 총근로" value={avg(settlements, s => s.result.totalWorkHours)} unit="h" />
                        <SumCard label="평균 S1" value={avg(settlements, s => s.result.premiumPay.s1)} unit="h" />
                        <SumCard label="52h 초과" value={settlements.filter(s => s.result.weeks.some(w => w.totalHours > 52)).length} unit="명" color="red" />
                        <SumCard label="평균 S3" value={avg(settlements, s => s.result.premiumPay.s3)} unit="h" />
                    </div>

                    {/* 직원별 테이블 */}
                    <div className="glass-card overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-surface-50 dark:bg-surface-800 text-left">
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300">직원</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">총근로</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">연장</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">야간</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">S1</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">S2</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right font-bold">S3</th>
                                    {hourlyWage && <th className="px-3 py-2.5 font-medium text-green-600 dark:text-green-400 text-right">금액(원)</th>}
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-center">52h</th>
                                    <th className="px-3 py-2.5" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                                {settlements.map(s => {
                                    const p = s.result.premiumPay;
                                    const has52 = s.result.weeks.some(w => w.totalHours > 52);
                                    const isExpanded = expandedEmp === s.employeeId;
                                    return (
                                        <Fragment key={s.employeeId}>
                                            <tr key={s.employeeId} className={`hover:bg-surface-50 dark:hover:bg-surface-800/30 cursor-pointer ${has52 ? 'bg-red-50/50 dark:bg-red-900/10' : ''}`} onClick={() => setExpandedEmp(isExpanded ? null : s.employeeId)}>
                                                <td className="px-3 py-2 font-medium text-surface-900 dark:text-surface-100">{s.employeeName}</td>
                                                <td className="px-3 py-2 text-right tabular-nums">{s.result.totalWorkHours.toFixed(1)}</td>
                                                <td className="px-3 py-2 text-right tabular-nums">{p.overtime.toFixed(1)}</td>
                                                <td className="px-3 py-2 text-right tabular-nums">{p.nightWork.toFixed(1)}</td>
                                                <td className="px-3 py-2 text-right tabular-nums font-semibold text-primary-600 dark:text-primary-400">{p.s1.toFixed(1)}</td>
                                                <td className="px-3 py-2 text-right tabular-nums">{p.s2.toFixed(1)}</td>
                                                <td className="px-3 py-2 text-right tabular-nums font-bold text-surface-900 dark:text-surface-100">{p.s3.toFixed(1)}</td>
                                                {hourlyWage && <td className="px-3 py-2 text-right tabular-nums font-semibold text-green-600 dark:text-green-400">{Math.round(p.s3 * hourlyWage).toLocaleString()}</td>}
                                                <td className="px-3 py-2 text-center">
                                                    {has52 ? <span className="text-red-600 dark:text-red-400 font-bold">⚠️</span> : <span className="text-green-500">✓</span>}
                                                </td>
                                                <td className="px-3 py-2 text-center text-surface-400">
                                                    <svg className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                                                    </svg>
                                                </td>
                                            </tr>
                                            {isExpanded && (
                                                <tr key={`${s.employeeId}-detail`}>
                                                    <td colSpan={hourlyWage ? 10 : 9} className="p-0">
                                                        <div className="bg-surface-50 dark:bg-surface-800/50 px-4 py-3">
                                                            <p className="text-xs font-semibold text-surface-500 mb-2">주차별 상세</p>
                                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                                                {s.result.weeks.map(w => (
                                                                    <div key={w.weekIndex} className={`rounded-lg p-2.5 text-xs ${w.totalHours > 52 ? 'bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700' : 'bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700'}`}>
                                                                        <div className="font-semibold text-surface-700 dark:text-surface-200 mb-1">
                                                                            {w.weekIndex + 1}주 ({w.startDay}~{w.endDay}일)
                                                                        </div>
                                                                        <div className="grid grid-cols-4 gap-1 text-[11px]">
                                                                            <Chip label="총" value={w.totalHours} warn={w.totalHours > 52} />
                                                                            <Chip label="연장" value={w.overtime} />
                                                                            <Chip label="야간" value={w.nightHours} />
                                                                            <Chip label="근무일" value={w.workDays} plain />
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
}

function avg(items: EmployeeSettlement[], fn: (s: EmployeeSettlement) => number): string {
    if (items.length === 0) return '0.0';
    return (items.reduce((sum, i) => sum + fn(i), 0) / items.length).toFixed(1);
}

function SumCard({ label, value, unit, color }: { label: string; value: string | number; unit: string; color?: string }) {
    return (
        <div className="glass-card p-3 text-center">
            <p className="text-xs text-surface-500 dark:text-surface-400 mb-0.5">{label}</p>
            <p className={`text-xl font-bold ${color === 'red' ? 'text-red-600 dark:text-red-400' : 'text-surface-900 dark:text-surface-100'}`}>
                {value}<span className="text-sm font-normal text-surface-400 ml-0.5">{unit}</span>
            </p>
        </div>
    );
}

function Chip({ label, value, warn, plain }: { label: string; value: number; warn?: boolean; plain?: boolean }) {
    return (
        <div className={`text-center rounded px-1 py-0.5 ${warn ? 'bg-red-200 dark:bg-red-800 text-red-800 dark:text-red-200' : ''}`}>
            <div className="text-surface-400">{label}</div>
            <div className={`font-bold ${warn ? 'text-red-700 dark:text-red-300' : 'text-surface-700 dark:text-surface-200'}`}>
                {plain ? value : `${value.toFixed(1)}h`}
            </div>
        </div>
    );
}
