import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useEmployeeIdentity from '../../hooks/useEmployeeIdentity';
import { getRoster, getOrgSettings, getPendingRequestCount } from '../../lib/firestore';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import { calculateMonthlySettlement, buildShiftMap, type SettlementResult } from '../../lib/settlementCalc';
import { formatYearMonth } from '../../lib/dateUtils';
import { getShiftBadgeColor } from '../../lib/shiftColorUtils';
import type { MonthlyRoster, OrgSettings } from '../../types';

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

export default function EmployeeDashboard() {
    const { orgId, teamId, employeeId, employeeName } = useEmployeeIdentity();
    const navigate = useNavigate();

    // 1분 간격 갱신 — 렌더마다 새 객체를 만들면 nextShift useMemo가 무력화되고,
    // 마운트 시점에 고정하면 오래 열어둔 탭에서 날짜·카운트다운이 어제에 머무름.
    // 매 틱마다 다음 분 경계까지를 재계산하는 재귀 setTimeout — 드리프트·백그라운드
    // 스로틀링에 자기보정되고, +1s 버퍼로 조기 발화 시 이전 분에 머무는 문제를 방지.
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        let alive = true;
        let timeoutId: ReturnType<typeof setTimeout>;
        const schedule = () => {
            const delay = 60_000 - (Date.now() % 60_000) + 1_000;
            timeoutId = setTimeout(() => {
                if (!alive) return; // 언마운트 후 재스케줄 방지
                setNow(new Date());
                schedule();
            }, delay);
        };
        schedule();
        return () => { alive = false; clearTimeout(timeoutId); };
    }, []);
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const todayDate = now.getDate();

    const { shiftTypes } = useShiftTypes(orgId, teamId);
    const shiftMap = useMemo(() => buildShiftMap(shiftTypes), [shiftTypes]);
    const { holidays: allHolidays } = useHolidays(year);
    const holidayDays = useMemo(() => {
        const prefix = formatYearMonth(year, month);
        return allHolidays
            .filter(h => h.date.startsWith(prefix))
            .map(h => parseInt(h.date.split('-')[2], 10));
    }, [year, month, allHolidays]);

    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [settlement, setSettlement] = useState<SettlementResult | null>(null);
    const [pendingCount, setPendingCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [legendOpen, setLegendOpen] = useState(false);

    useEffect(() => {
        if (!orgId || !teamId || !employeeId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
            setLoading(false);
            return;
        }

        setLoading(true);
        Promise.all([
            getRoster(orgId, teamId, year, month),
            getOrgSettings(orgId),
            getPendingRequestCount(orgId, teamId),
        ]).then(([rosterData, settings, count]) => {
            setRoster(rosterData);
            setPendingCount(count);

            if (rosterData && settings && shiftTypes.length > 0) {
                const empData = rosterData.employees.find(e => e.employeeId === employeeId);
                if (empData) {
                    const codes = empData.days.map(d => d.code || '');
                    const result = calculateMonthlySettlement({
                        codes,
                        year,
                        month,
                        shiftTypes,
                        settings: settings as OrgSettings,
                        holidayDays,
                    });
                    setSettlement(result);
                }
            }
        }).catch(console.error)
            .finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orgId, teamId, employeeId, year, month, shiftTypes.length]);

    // 오늘의 근무 데이터
    const todayShift = useMemo(() => {
        if (!roster || !employeeId) return null;
        const emp = roster.employees.find(e => e.employeeId === employeeId);
        if (!emp) return null;
        const dayIdx = todayDate - 1;
        if (dayIdx < 0 || dayIdx >= emp.days.length) return null;
        const code = emp.days[dayIdx]?.code || '';
        const shift = shiftMap[code];
        return { code, shift };
    }, [roster, employeeId, todayDate, shiftMap]);

    // 이번 주 데이터
    const weekData = useMemo(() => {
        if (!roster || !employeeId) return [];
        const emp = roster.employees.find(e => e.employeeId === employeeId);
        if (!emp) return [];

        const today = new Date(year, month - 1, todayDate);
        const currentDow = today.getDay();
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - currentDow);

        const days: { date: number; dow: number; code: string; isToday: boolean; inMonth: boolean }[] = [];
        for (let i = 0; i < 7; i++) {
            const d = new Date(weekStart);
            d.setDate(weekStart.getDate() + i);
            const dm = d.getDate();
            const inMonth = d.getMonth() + 1 === month && d.getFullYear() === year;
            const code = inMonth && dm >= 1 && dm <= emp.days.length
                ? (emp.days[dm - 1]?.code || '') : '';
            days.push({
                date: dm,
                dow: d.getDay(),
                code,
                isToday: dm === todayDate && inMonth,
                inMonth,
            });
        }
        return days;
    }, [roster, employeeId, year, month, todayDate]);

    // 다음 근무 카운트다운
    // eslint-disable-next-line react-hooks/preserve-manual-memoization -- 수동 useMemo 의존성 유지 — React Compiler 추론과 불일치하나 현 동작이 의도된 것
    const nextShift = useMemo(() => {
        if (!roster || !employeeId) return null;
        const emp = roster.employees.find(e => e.employeeId === employeeId);
        if (!emp) return null;

        for (let i = todayDate; i <= emp.days.length; i++) {
            const code = emp.days[i]?.code || '';
            if (code && code !== '비' && code !== '휴' && shiftMap[code]) {
                const target = new Date(year, month - 1, i + 1);
                const [h, m] = (shiftMap[code].startTime || '09:00').split(':').map(Number);
                target.setHours(h, m, 0, 0);
                const diff = target.getTime() - now.getTime();
                if (diff > 0) {
                    const hours = Math.floor(diff / (1000 * 60 * 60));
                    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                    return { code, date: i + 1, time: shiftMap[code].startTime, hours, mins, name: shiftMap[code].name };
                }
            }
        }
        return null;
    }, [roster, employeeId, todayDate, shiftMap, year, month, now]);

    const toggleLegend = useCallback(() => setLegendOpen(prev => !prev), []);

    // 근무종류 목록 (비번/휴가 제외한 실근무 + 비번/휴가 분리)
    const workShifts = useMemo(() => shiftTypes.filter(st => st.code !== '비' && st.code !== '휴'), [shiftTypes]);
    const offShifts = useMemo(() => shiftTypes.filter(st => st.code === '비' || st.code === '휴'), [shiftTypes]);

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 spinner" />
            </div>
        );
    }

    return (
        <div className="space-y-4 max-w-md mx-auto">
            {/* 인사말 */}
            <div>
                <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">
                    {getGreeting()}, {employeeName || '직원'}님 👋
                </h1>
                <p className="text-sm text-surface-500 dark:text-surface-400 mt-0.5">
                    {year}년 {month}월 {todayDate}일 ({WEEK_LABELS[now.getDay()]})
                </p>
            </div>

            {/* 오늘의 근무 */}
            <div className="glass-card p-4">
                <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-surface-900 dark:text-surface-100 text-sm">
                        오늘의 근무
                    </h2>
                    <button
                        onClick={() => navigate('/employee/schedule')}
                        className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                    >
                        근무표 보기 →
                    </button>
                </div>
                {todayShift ? (
                    <div className="flex items-center gap-4">
                        <div className={`w-14 h-14 rounded-xl flex items-center justify-center text-xl font-bold ${getShiftBadgeColor(todayShift.code)}`}>
                            {todayShift.code}
                        </div>
                        <div className="flex-1">
                            <p className="font-semibold text-surface-900 dark:text-surface-100">
                                {todayShift.shift?.name || todayShift.code}
                            </p>
                            {todayShift.shift && todayShift.code !== '비' && todayShift.code !== '휴' ? (
                                <p className="text-sm text-surface-500 dark:text-surface-400">
                                    {todayShift.shift.startTime} ~ {todayShift.shift.endTime}
                                    <span className="ml-2 text-xs">({todayShift.shift.actualWorkHours}h)</span>
                                </p>
                            ) : (
                                <p className="text-sm text-surface-500 dark:text-surface-400">
                                    {todayShift.code === '비' ? '오늘은 쉬는 날이에요 😊' : '유급휴가입니다 🌴'}
                                </p>
                            )}
                        </div>
                    </div>
                ) : (
                    <p className="text-surface-400 text-sm">근무 데이터가 없습니다.</p>
                )}
            </div>

            {/* 이번 주 근무 캘린더 */}
            <div className="glass-card p-4">
                <h2 className="font-semibold text-surface-900 dark:text-surface-100 text-sm mb-3">이번 주</h2>
                <div className="grid grid-cols-7 gap-1">
                    {WEEK_LABELS.map((label, i) => (
                        <div key={label} className={`text-center text-[10px] font-medium mb-1 ${i === 0 ? 'text-red-400' : i === 6 ? 'text-blue-400' : 'text-surface-400'}`}>
                            {label}
                        </div>
                    ))}
                    {weekData.map((d, i) => {
                        const shift = d.code ? shiftMap[d.code] : null;
                        const timeLabel = shift && d.code !== '비' && d.code !== '휴'
                            ? `${shift.startTime?.slice(0, 5).replace(':', '')}~${shift.endTime?.slice(0, 5).replace(':', '')}`
                            : null;
                        return (
                            <div
                                key={i}
                                className={`text-center py-1.5 rounded-lg transition-all ${d.isToday
                                    ? 'ring-2 ring-primary-500 ring-offset-1 dark:ring-offset-surface-800'
                                    : ''
                                    }`}
                            >
                                <div className={`text-[10px] mb-0.5 ${d.inMonth ? 'text-surface-500 dark:text-surface-400' : 'text-surface-300 dark:text-surface-600'}`}>
                                    {d.date}
                                </div>
                                {d.code ? (
                                    <span className={`inline-block text-xs font-bold w-6 h-6 leading-6 rounded-md ${getShiftBadgeColor(d.code)}`}>
                                        {d.code}
                                    </span>
                                ) : (
                                    <span className="inline-block w-6 h-6 text-xs text-surface-300 dark:text-surface-600 leading-6">-</span>
                                )}
                                {timeLabel && (
                                    <div className="text-[8px] text-surface-400 dark:text-surface-500 mt-0.5 leading-tight whitespace-nowrap">
                                        {shift!.startTime?.slice(0, 5)}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* 근무시간 요약 & 미처리 요청 */}
            <div className="grid grid-cols-2 gap-3">
                {/* 근무시간 */}
                <div className="glass-card p-4">
                    <h3 className="text-xs text-surface-500 dark:text-surface-400 mb-2">이번 달 근로</h3>
                    {settlement ? (
                        <div className="space-y-2">
                            <div>
                                <div className="text-xl font-bold text-surface-900 dark:text-surface-100 tabular-nums">
                                    {settlement.totalWorkHours}<span className="text-sm font-normal text-surface-400">h</span>
                                </div>
                                <div className="w-full bg-surface-100 dark:bg-surface-700 rounded-full h-1.5 mt-1">
                                    <div
                                        className="bg-primary-500 h-1.5 rounded-full transition-all"
                                        style={{ width: `${Math.min(100, (settlement.totalWorkHours / 174) * 100)}%` }}
                                    />
                                </div>
                            </div>
                            {settlement.premiumPay.overtime > 0 && (
                                <div className="text-[10px] text-amber-600 dark:text-amber-400">
                                    연장 {settlement.premiumPay.overtime}h
                                </div>
                            )}
                            {settlement.premiumPay.nightWork > 0 && (
                                <div className="text-[10px] text-indigo-600 dark:text-indigo-400">
                                    야간 {settlement.premiumPay.nightWork}h
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="text-xl font-bold text-surface-300 dark:text-surface-600">-</p>
                    )}
                </div>

                {/* 미처리 요청 */}
                <div
                    className="glass-card p-4 cursor-pointer hover:border-primary-300 dark:hover:border-primary-600 transition-colors"
                    onClick={() => navigate('/employee/requests')}
                >
                    <h3 className="text-xs text-surface-500 dark:text-surface-400 mb-2">미처리 요청</h3>
                    <div className="flex items-center gap-2">
                        <div className={`text-xl font-bold tabular-nums ${pendingCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-surface-300 dark:text-surface-600'}`}>
                            {pendingCount}
                        </div>
                        <span className="text-sm text-surface-400">건</span>
                    </div>
                    {pendingCount > 0 && (
                        <p className="text-[10px] text-amber-500 mt-1">확인이 필요합니다</p>
                    )}
                </div>
            </div>

            {/* 다음 근무 카운트다운 */}
            {nextShift && (
                <div className="glass-card p-4 bg-linear-to-r from-primary-50 to-primary-100/50 dark:from-primary-900/20 dark:to-primary-800/10 border-primary-200/50 dark:border-primary-700/30">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-xs text-primary-600 dark:text-primary-400 font-medium mb-1">다음 근무</h3>
                            <p className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                                {nextShift.date}일 {nextShift.name} ({nextShift.time})
                            </p>
                        </div>
                        <div className="text-right">
                            <div className="text-lg font-bold text-primary-600 dark:text-primary-400 tabular-nums">
                                {nextShift.hours > 0 && <>{nextShift.hours}<span className="text-xs font-normal">시간 </span></>}
                                {nextShift.mins}<span className="text-xs font-normal">분</span>
                            </div>
                            <p className="text-[10px] text-primary-500/70 dark:text-primary-400/70">후 출근</p>
                        </div>
                    </div>
                </div>
            )}

            {/* 근무종류 범례 */}
            {shiftTypes.length > 0 && (
                <div className="glass-card overflow-hidden">
                    <button
                        onClick={toggleLegend}
                        className="w-full flex items-center justify-between p-3 text-left hover:bg-surface-50 dark:hover:bg-surface-800/30 transition-colors"
                    >
                        <span className="text-sm font-semibold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                            📋 근무종류 시간표
                        </span>
                        <svg
                            className={`w-4 h-4 text-surface-400 transition-transform ${legendOpen ? 'rotate-180' : ''}`}
                            fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"
                        >
                            <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                        </svg>
                    </button>
                    {legendOpen && (
                        <div className="px-3 pb-3 space-y-1.5">
                            {workShifts.map(st => (
                                <div key={st.id} className="flex items-center gap-2 text-sm">
                                    <span className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${getShiftBadgeColor(st.code)}`}>
                                        {st.code}
                                    </span>
                                    <span className="font-medium text-surface-800 dark:text-surface-200 min-w-[52px]">{st.name}</span>
                                    <span className="text-surface-500 dark:text-surface-400 text-xs tabular-nums">
                                        {st.startTime} ~ {st.endTime}
                                    </span>
                                    <span className="text-surface-400 dark:text-surface-500 text-xs ml-auto">
                                        {st.actualWorkHours}h
                                    </span>
                                </div>
                            ))}
                            {offShifts.length > 0 && (
                                <>
                                    <div className="border-t border-surface-100 dark:border-surface-700 my-1" />
                                    {offShifts.map(st => (
                                        <div key={st.id} className="flex items-center gap-2 text-sm">
                                            <span className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${getShiftBadgeColor(st.code)}`}>
                                                {st.code}
                                            </span>
                                            <span className="font-medium text-surface-800 dark:text-surface-200">{st.name}</span>
                                        </div>
                                    ))}
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* 빠른 액션 */}
            <div className="grid grid-cols-2 gap-3">
                <button
                    onClick={() => navigate('/employee/requests/overtime')}
                    className="glass-card p-3 text-left hover:border-amber-300 dark:hover:border-amber-600 transition-colors group"
                >
                    <div className="text-lg mb-1">⏰</div>
                    <p className="text-sm font-medium text-surface-900 dark:text-surface-100 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                        연장근로 신청
                    </p>
                </button>
                <button
                    onClick={() => navigate('/employee/requests/shift-change')}
                    className="glass-card p-3 text-left hover:border-primary-300 dark:hover:border-primary-600 transition-colors group"
                >
                    <div className="text-lg mb-1">🔄</div>
                    <p className="text-sm font-medium text-surface-900 dark:text-surface-100 group-hover:text-primary-600 dark:group-hover:text-primary-400 transition-colors">
                        근무변경 신청
                    </p>
                </button>
            </div>
        </div>
    );
}

function getGreeting(): string {
    const h = new Date().getHours();
    if (h < 6) return '새벽이에요';
    if (h < 12) return '좋은 아침이에요';
    if (h < 18) return '좋은 오후예요';
    return '수고하셨어요';
}


