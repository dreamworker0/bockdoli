import { useState, useEffect, useMemo } from 'react';
import useEmployeeIdentity from '../../hooks/useEmployeeIdentity';
import { getRoster, getOrgSettings } from '../../lib/firestore';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import { calculateMonthlySettlement, type SettlementResult } from '../../lib/settlementCalc';
import { formatYearMonth } from '../../lib/dateUtils';
import type { OrgSettings } from '../../types';

export default function MonthlySummary() {
    const { orgId, teamId, employeeId } = useEmployeeIdentity();

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [result, setResult] = useState<SettlementResult | null>(null);
    const [loading, setLoading] = useState(true);

    const { shiftTypes } = useShiftTypes(orgId, teamId);
    const { holidays: allHolidays } = useHolidays(year);
    const holidayDays = useMemo(() => {
        const prefix = formatYearMonth(year, month);
        return allHolidays
            .filter(h => h.date.startsWith(prefix))
            .map(h => parseInt(h.date.split('-')[2], 10));
    }, [year, month, allHolidays]);
    const holidayDaysKey = JSON.stringify(holidayDays);

    useEffect(() => {
        if (!orgId || !teamId || !employeeId || shiftTypes.length === 0) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
            setLoading(false);
            return;
        }
        setLoading(true);

        Promise.all([
            getRoster(orgId, teamId, year, month),
            getOrgSettings(orgId),
        ]).then(([roster, settings]) => {
            if (!roster || !settings) { setResult(null); return; }
            const empData = roster.employees.find(e => e.employeeId === employeeId);
            if (!empData) { setResult(null); return; }

            const codes = empData.days.map(d => d.code || '');
            const settlement = calculateMonthlySettlement({
                codes,
                year,
                month,
                shiftTypes,
                settings: settings as OrgSettings,
                holidayDays,
            });
            setResult(settlement);
        }).catch(console.error)
            .finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orgId, teamId, employeeId, year, month, shiftTypes, holidayDaysKey]);

    const goMonth = (delta: number) => {
        let m = month + delta;
        let y = year;
        if (m < 1) { m = 12; y--; }
        if (m > 12) { m = 1; y++; }
        setYear(y);
        setMonth(m);
    };

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="max-w-md mx-auto space-y-4">
            {/* 월 네비게이션 */}
            <div className="flex items-center justify-between">
                <button onClick={() => goMonth(-1)} className="btn-icon" aria-label="이전 달">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
                </button>
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                    {year}년 {month}월 정산
                </h2>
                <button onClick={() => goMonth(1)} className="btn-icon" aria-label="다음 달">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                </button>
            </div>

            {!result ? (
                <div className="glass-card p-8 text-center">
                    <div className="text-4xl mb-3">💰</div>
                    <p className="text-surface-500 dark:text-surface-400">이번 달 정산 데이터가 없습니다.</p>
                </div>
            ) : (
                <>
                    {/* 핵심 요약 */}
                    <div className="grid grid-cols-2 gap-3">
                        <StatCard label="총 근로" value={result.totalWorkHours} unit="h" color="primary" />
                        <StatCard label="근무일수" value={result.totalWorkDays} unit="일" color="primary" />
                        <StatCard label="연장근로" value={result.premiumPay.overtime} unit="h" color="amber" />
                        <StatCard label="야간근로" value={result.premiumPay.nightWork} unit="h" color="indigo" />
                    </div>

                    {/* 가산수당 카드 */}
                    <div className="glass-card p-4 space-y-3">
                        <h3 className="font-semibold text-surface-900 dark:text-surface-100">가산수당 (시수)</h3>
                        <div className="space-y-2">
                            <PremiumRow label="S1 (연장+야간/3)" value={result.premiumPay.s1} desc={`${result.premiumPay.overtime} + ${result.premiumPay.nightWork}/3`} highlight />
                            <PremiumRow label="휴일 8h이내" value={result.premiumPay.holidayUnder8} />
                            <PremiumRow label="휴일 8h초과" value={result.premiumPay.holidayOver8} />
                            <PremiumRow label="S2 (휴일가산)" value={result.premiumPay.s2} />
                            <div className="border-t border-surface-200 dark:border-surface-600 pt-2">
                                <PremiumRow label="S3 (합계)" value={result.premiumPay.s3} highlight />
                            </div>
                        </div>
                    </div>

                    {/* 주차별 요약 */}
                    <div className="glass-card p-4 space-y-2">
                        <h3 className="font-semibold text-surface-900 dark:text-surface-100">주차별 요약</h3>
                        {result.weeks.map(w => (
                            <div key={w.weekIndex} className="flex items-center justify-between text-sm py-1">
                                <span className="text-surface-600 dark:text-surface-300">
                                    {w.weekIndex + 1}주 ({w.startDay}~{w.endDay}일)
                                </span>
                                <div className="flex gap-3 text-xs tabular-nums">
                                    <span>{w.totalHours}h</span>
                                    {w.overtime > 0 && <span className="text-amber-600 dark:text-amber-400">+{w.overtime}h</span>}
                                    {w.nightHours > 0 && <span className="text-indigo-600 dark:text-indigo-400">야{w.nightHours}h</span>}
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

function StatCard({ label, value, unit, color }: { label: string; value: number; unit: string; color: string }) {
    const colorClasses: Record<string, string> = {
        primary: 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300',
        amber: 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
        indigo: 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300',
    };
    return (
        <div className={`rounded-xl p-3 ${colorClasses[color] || colorClasses.primary}`}>
            <p className="text-xs opacity-70 mb-0.5">{label}</p>
            <p className="text-xl font-bold">{value}<span className="text-sm font-normal ml-0.5">{unit}</span></p>
        </div>
    );
}

function PremiumRow({ label, value, desc, highlight }: { label: string; value: number; desc?: string; highlight?: boolean }) {
    return (
        <div className="flex items-center justify-between">
            <div>
                <span className={`text-sm ${highlight ? 'font-semibold text-surface-900 dark:text-surface-100' : 'text-surface-600 dark:text-surface-300'}`}>{label}</span>
                {desc && <span className="text-[10px] text-surface-400 ml-1">({desc})</span>}
            </div>
            <span className={`tabular-nums ${highlight ? 'text-lg font-bold text-primary-600 dark:text-primary-400' : 'text-sm text-surface-900 dark:text-surface-100'}`}>
                {value.toFixed(1)}h
            </span>
        </div>
    );
}
