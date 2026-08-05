import { useState, useEffect, useMemo, Fragment } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import { getRoster, getOrgSettings, getShiftTypes, getHolidayDaysForMonth } from '../../lib/firestore';
import { calculateMonthlySettlement, type SettlementResult } from '../../lib/settlementCalc';
import MonthPicker from '../common/MonthPicker';
import type { MonthlyRoster, OrgSettings, ShiftType } from '../../types';

type ViewMode = 'horizontal' | 'vertical' | 'calendar' | 'premium';

interface TeamRosterData {
    teamId: string;
    teamName: string;
    roster: MonthlyRoster;
    settings: OrgSettings;
    shiftTypes: ShiftType[];
    settlements: Map<string, SettlementResult>;
}

/** 근무코드 → 색상 클래스 */
function getCodeColor(code: string): string {
    const map: Record<string, string> = {
        '주': 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300',
        '야': 'bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300',
        '조': 'bg-cyan-100 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-300',
        '만': 'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300',
        '비': 'bg-surface-100 dark:bg-surface-700/50 text-surface-400 dark:text-surface-500',
        '휴': 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300',
        '종': 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300',
    };
    return map[code] || 'bg-surface-50 dark:bg-surface-800 text-surface-600 dark:text-surface-300';
}

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

export default function IntegratedRoster() {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams } = useTeams();

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
    const [data, setData] = useState<TeamRosterData[]>([]);
    const [loading, setLoading] = useState(false);
    const [viewMode, setViewMode] = useState<ViewMode>('horizontal');
    const [holidayDays, setHolidayDays] = useState<number[]>([]);

    // 기본: 전체 팀 선택
    useEffect(() => {
        if (teams.length > 0 && selectedTeams.length === 0) {
             
            // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
            setSelectedTeams(teams.map(t => t.id));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only run when teams load
    }, [teams]);

    // 공휴일 dayIndex 목록
    useEffect(() => {
        getHolidayDaysForMonth(year, month)
            .then(setHolidayDays)
            .catch(() => setHolidayDays([]));
    }, [year, month]);

    // 팀별 데이터 로드 (roster + settings + shiftTypes + settlements)
    useEffect(() => {
        if (!orgId || selectedTeams.length === 0) return;
         
        // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
        setLoading(true);

        // 기관 설정은 팀과 무관하므로 1회만 조회
        const settingsPromise = getOrgSettings(orgId);

        const promises = selectedTeams.map(async (tid) => {
            const team = teams.find(t => t.id === tid);
            const [roster, settings, shiftTypes] = await Promise.all([
                getRoster(orgId, tid, year, month),
                settingsPromise,
                getShiftTypes(orgId, tid),
            ]);
            if (!roster || !settings) return null;

            // 각 직원 정산 계산
            const settlements = new Map<string, SettlementResult>();
            for (const emp of roster.employees) {
                const codes = emp.days.map(d => d.code);
                const overrides: Record<number, { workHours?: number; nightHours?: number }> = {};
                if (roster.hourOverrides?.[emp.employeeId]) {
                    for (const [dayStr, ov] of Object.entries(roster.hourOverrides[emp.employeeId])) {
                        overrides[Number(dayStr)] = {
                            workHours: ov.actualWorkHours,
                            nightHours: ov.nightHours,
                        };
                    }
                }
                try {
                    const result = calculateMonthlySettlement({
                        codes,
                        year,
                        month,
                        shiftTypes,
                        settings,
                        holidayDays,
                        hourOverrides: Object.keys(overrides).length > 0 ? overrides : undefined,
                    });
                    settlements.set(emp.employeeId, result);
                } catch { /* 정산 실패 — 무시 */ }
            }

            return {
                teamId: tid,
                teamName: team?.name || tid,
                roster,
                settings,
                shiftTypes,
                settlements,
            } as TeamRosterData;
        });

        Promise.all(promises)
            .then(results => setData(results.filter(Boolean) as TeamRosterData[]))
            .catch(console.error)
            .finally(() => setLoading(false));
    }, [orgId, selectedTeams, year, month, teams, holidayDays]);

    const daysInMonth = new Date(year, month, 0).getDate();

    const toggleTeam = (tid: string) => {
        setSelectedTeams(prev =>
            prev.includes(tid) ? prev.filter(id => id !== tid) : [...prev, tid]
        );
    };

    // ===== 뷰별 타이틀 =====
    const viewTitle = viewMode === 'horizontal' ? '가로형' : viewMode === 'vertical' ? '세로형' : viewMode === 'calendar' ? '달력형' : '가산수당';

    // 모든 직원 목록 (세로형에서 사용)
    const allEmployees = useMemo(() => {
        return data.flatMap(td => td.roster.employees.map(e => ({
            ...e,
            teamId: td.teamId,
            teamName: td.teamName,
        })));
    }, [data]);

    // ===== 근무 코드 범례 =====
    const allCodes = useMemo(() => {
        const codeSet = new Map<string, string>();
        for (const td of data) {
            for (const st of td.shiftTypes) {
                if (!codeSet.has(st.code)) codeSet.set(st.code, st.name);
            }
        }
        return Array.from(codeSet.entries());
    }, [data]);

    return (
        <div className="space-y-5">
            <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">통합 근무표</h1>
                <div className="flex-1" />
                <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />
                <button onClick={() => window.print()} className="btn-primary text-sm no-print">인쇄</button>
            </div>

            {/* 뷰 탭 + 팀 필터 */}
            <div className="flex flex-col sm:flex-row gap-3 no-print">
                <div className="flex rounded-lg bg-surface-100 dark:bg-surface-800 p-0.5 gap-0.5">
                    {([
                        { key: 'horizontal' as ViewMode, label: '가로형', icon: '↔' },
                        { key: 'vertical' as ViewMode, label: '세로형', icon: '↕' },
                        { key: 'calendar' as ViewMode, label: '달력형', icon: '📅' },
                        { key: 'premium' as ViewMode, label: '가산수당', icon: '₩' },
                    ]).map(v => (
                        <button
                            key={v.key}
                            onClick={() => setViewMode(v.key)}
                            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${viewMode === v.key
                                ? 'bg-white dark:bg-surface-700 text-primary-600 dark:text-primary-400 shadow-xs'
                                : 'text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:hover:text-surface-200'}`}
                        >
                            {v.icon} {v.label}
                        </button>
                    ))}
                </div>
                <div className="flex gap-1.5 flex-wrap">
                    {teams.map(t => (
                        <button
                            key={t.id}
                            onClick={() => toggleTeam(t.id)}
                            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${selectedTeams.includes(t.id) ? 'bg-primary-600 text-white' : 'bg-surface-100 dark:bg-surface-700 text-surface-500 dark:text-surface-400'}`}
                        >
                            {t.name}
                        </button>
                    ))}
                </div>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-12"><div className="w-8 h-8 spinner" /></div>
            ) : data.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-4xl mb-3">📋</div>
                    <p className="text-surface-500 dark:text-surface-400">선택된 팀의 근무표가 없습니다.</p>
                </div>
            ) : (
                <>
                    {/* 근무코드 범례 */}
                    {viewMode !== 'premium' && allCodes.length > 0 && (
                        <div className="flex flex-wrap gap-2 text-xs no-print">
                            {allCodes.map(([code, name]) => (
                                <span key={code} className={`inline-flex items-center gap-1 px-2 py-1 rounded-md ${getCodeColor(code)}`}>
                                    <strong>{code}</strong> {name}
                                </span>
                            ))}
                        </div>
                    )}

                    {viewMode === 'horizontal' && <HorizontalView data={data} year={year} month={month} daysInMonth={daysInMonth} holidayDays={holidayDays} viewTitle={viewTitle} />}
                    {viewMode === 'vertical' && <VerticalView allEmployees={allEmployees} data={data} year={year} month={month} daysInMonth={daysInMonth} holidayDays={holidayDays} viewTitle={viewTitle} />}
                    {viewMode === 'calendar' && <CalendarView data={data} year={year} month={month} daysInMonth={daysInMonth} holidayDays={holidayDays} viewTitle={viewTitle} />}
                    {viewMode === 'premium' && <PremiumView data={data} year={year} month={month} viewTitle={viewTitle} />}
                </>
            )}
        </div>
    );
}

/* ═══════════════════ 가로형 뷰 ═══════════════════ */
function HorizontalView({ data, year, month, daysInMonth, holidayDays, viewTitle }: {
    data: TeamRosterData[]; year: number; month: number; daysInMonth: number; holidayDays: number[]; viewTitle: string;
}) {
    return (
        <div className="glass-card overflow-x-auto">
            <div className="print-only print-header">{year}년 {month}월 통합 근무표 ({viewTitle})</div>
            <table className="w-full text-xs border-collapse">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="px-2 py-2 text-left font-medium sticky left-0 bg-surface-50 dark:bg-surface-800 z-10 min-w-[50px] border-r border-surface-200 dark:border-surface-700">팀</th>
                        <th className="px-2 py-2 text-left font-medium sticky left-[50px] bg-surface-50 dark:bg-surface-800 z-10 min-w-[60px] border-r border-surface-200 dark:border-surface-700">이름</th>
                        {Array.from({ length: daysInMonth }, (_, i) => {
                            const day = i + 1;
                            const dow = new Date(year, month - 1, day).getDay();
                            const isHoliday = holidayDays.includes(day);
                            return (
                                <th key={i} className={`px-0.5 py-1 text-center min-w-[28px] ${dow === 6 ? 'border-r-2 border-surface-300 dark:border-surface-600' : ''} ${isHoliday || dow === 0 ? 'text-red-500' : dow === 6 ? 'text-blue-500' : 'text-surface-500'}`}>
                                    <div>{day}</div>
                                    <div className="text-[9px]">{WEEK_LABELS[dow]}</div>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {data.map((td, teamIdx) => (
                        <Fragment key={td.teamId}>{td.roster.employees.map((emp, empIdx) => (
                            <tr key={`${td.teamId}-${emp.employeeId}`} className={`hover:bg-surface-50 dark:hover:bg-surface-800/30 ${empIdx === 0 && teamIdx > 0 ? 'border-t-2 border-primary-300 dark:border-primary-700' : ''}`}>
                                {empIdx === 0 && (
                                    <td rowSpan={td.roster.employees.length} className="px-2 py-1 font-bold text-primary-600 dark:text-primary-400 sticky left-0 bg-white dark:bg-surface-900 z-10 border-r border-surface-200 dark:border-surface-700 align-top">
                                        {td.teamName}
                                    </td>
                                )}
                                <td className="px-2 py-1 font-medium text-surface-900 dark:text-surface-100 sticky left-[50px] bg-white dark:bg-surface-900 z-10 border-r border-surface-200 dark:border-surface-700 whitespace-nowrap">
                                    {emp.employeeName}
                                </td>
                                {emp.days.map((cell, dayIdx) => {
                                    const cellDow = new Date(year, month - 1, dayIdx + 1).getDay();
                                    return (
                                        <td key={dayIdx} className={`px-0.5 py-1 text-center ${cellDow === 6 ? 'border-r-2 border-surface-300 dark:border-surface-600' : ''}`}>
                                            {cell.code ? (
                                                <span className={`inline-block w-full rounded-sm text-[10px] font-bold px-0.5 py-0.5 ${getCodeColor(cell.code)}`}>
                                                    {cell.code}
                                                </span>
                                            ) : (
                                                <span className="text-surface-300 dark:text-surface-600">·</span>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}</Fragment>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/* ═══════════════════ 세로형(피벗) 뷰 ═══════════════════ */
function VerticalView({ allEmployees, data, year, month, daysInMonth, holidayDays, viewTitle }: {
    allEmployees: { employeeId: string; employeeName: string; days: { code: string }[]; teamId: string; teamName: string }[];
    data: TeamRosterData[]; year: number; month: number; daysInMonth: number; holidayDays: number[]; viewTitle: string;
}) {
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month;
    const todayDay = today.getDate();

    // 팀 그룹별 직원 인덱스
    const teamGroups = useMemo(() => {
        const groups: { teamName: string; startIdx: number; count: number }[] = [];
        let idx = 0;
        for (const td of data) {
            groups.push({ teamName: td.teamName, startIdx: idx, count: td.roster.employees.length });
            idx += td.roster.employees.length;
        }
        return groups;
    }, [data]);

    return (
        <div className="glass-card overflow-x-auto">
            <div className="print-only print-header">{year}년 {month}월 통합 근무표 ({viewTitle})</div>
            <table className="text-sm border-collapse">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="px-1 py-2 text-center font-medium sticky left-0 bg-surface-50 dark:bg-surface-800 z-10 min-w-[36px] border-r border-surface-200 dark:border-surface-700">날짜</th>
                        <th className="px-1 py-2 text-center font-medium min-w-[28px] border-r border-surface-200 dark:border-surface-700">요일</th>
                        {teamGroups.map((g, gi) => (
                            <th key={gi} colSpan={g.count} className="px-2 py-1 text-center font-bold text-primary-600 dark:text-primary-400 border-r border-surface-200 dark:border-surface-700">
                                {g.teamName}
                            </th>
                        ))}
                    </tr>
                    <tr className="bg-surface-50 dark:bg-surface-800 border-b border-surface-200 dark:border-surface-700">
                        <th className="sticky left-0 bg-surface-50 dark:bg-surface-800 z-10 border-r border-surface-200 dark:border-surface-700" />
                        <th className="border-r border-surface-200 dark:border-surface-700" />
                        {allEmployees.map((e, i) => (
                            <th key={i} className={`px-1 py-1.5 text-center font-medium text-surface-700 dark:text-surface-300 min-w-[40px] ${i > 0 && allEmployees[i - 1].teamId !== e.teamId ? 'border-l-2 border-primary-300 dark:border-primary-700' : ''}`}>
                                <div className="truncate max-w-[50px] text-xs">{e.employeeName}</div>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {Array.from({ length: daysInMonth }, (_, i) => {
                        const day = i + 1;
                        const dow = new Date(year, month - 1, day).getDay();
                        const isHoliday = holidayDays.includes(day);
                        const isToday = isCurrentMonth && day === todayDay;
                        return (
                            <tr key={i} className={`${isToday ? 'bg-primary-50 dark:bg-primary-900/20' : ''} ${dow === 6 ? 'border-b-2 border-surface-300 dark:border-surface-600' : ''} hover:bg-surface-50 dark:hover:bg-surface-800/30`}>
                                <td className={`px-1 py-1 text-center font-medium sticky left-0 z-10 border-r border-surface-200 dark:border-surface-700 ${isToday ? 'bg-primary-50 dark:bg-primary-900/20 font-bold' : 'bg-white dark:bg-surface-900'} ${isHoliday || dow === 0 ? 'text-red-500' : dow === 6 ? 'text-blue-500' : 'text-surface-700 dark:text-surface-300'}`}>
                                    {day}
                                </td>
                                <td className={`px-1 py-1 text-center border-r border-surface-200 dark:border-surface-700 text-xs ${isHoliday || dow === 0 ? 'text-red-500' : dow === 6 ? 'text-blue-500' : 'text-surface-400'}`}>
                                    {WEEK_LABELS[dow]}
                                </td>
                                {allEmployees.map((e, ei) => {
                                    const code = e.days[i]?.code || '';
                                    return (
                                        <td key={ei} className={`px-0.5 py-1 text-center ${ei > 0 && allEmployees[ei - 1].teamId !== e.teamId ? 'border-l-2 border-primary-300 dark:border-primary-700' : ''}`}>
                                            {code ? (
                                                <span className={`inline-block w-full rounded-sm text-xs font-bold px-0.5 py-0.5 ${getCodeColor(code)}`}>
                                                    {code}
                                                </span>
                                            ) : (
                                                <span className="text-surface-300 dark:text-surface-600">·</span>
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


/* ═══════════════════ 달력형 뷰 ═══════════════════ */
function CalendarView({ data, year, month, daysInMonth, holidayDays, viewTitle }: {
    data: TeamRosterData[]; year: number; month: number; daysInMonth: number; holidayDays: number[]; viewTitle: string;
}) {
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month;
    const todayDay = today.getDate();
    const firstDow = new Date(year, month - 1, 1).getDay();

    // 달력 주 단위 분할
    const weeks: (number | null)[][] = [];
    let week: (number | null)[] = Array(firstDow).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
        week.push(d);
        if (week.length === 7) { weeks.push(week); week = []; }
    }
    if (week.length > 0) { while (week.length < 7) week.push(null); weeks.push(week); }

    return (
        <div className="glass-card p-4">
            <div className="print-only print-header">{year}년 {month}월 통합 근무표 ({viewTitle})</div>

            {/* 요일 헤더 */}
            <div className="grid grid-cols-7 border border-surface-300 dark:border-surface-600">
                {WEEK_LABELS.map((label, i) => (
                    <div key={i} className={`text-center text-sm font-bold py-2 border-r last:border-r-0 border-surface-300 dark:border-surface-600 ${i === 0 ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' :
                        i === 6 ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400' :
                            'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300'
                        }`}>
                        {label}
                    </div>
                ))}
            </div>

            {/* 달력 그리드 */}
            {weeks.map((wk, wi) => (
                <div key={wi} className="grid grid-cols-7 border-l border-r border-b border-surface-300 dark:border-surface-600">
                    {wk.map((day, di) => {
                        if (day === null) return (
                            <div key={`e-${wi}-${di}`} className="min-h-[80px] bg-surface-50/50 dark:bg-surface-800/30 border-r last:border-r-0 border-surface-300 dark:border-surface-600" />
                        );

                        const dow = new Date(year, month - 1, day).getDay();
                        const isHoliday = holidayDays.includes(day);
                        const isToday = isCurrentMonth && day === todayDay;
                        const dayIdx = day - 1;
                        const isSunOrHoliday = isHoliday || dow === 0;

                        return (
                            <div key={day} className={`min-h-[80px] border-r last:border-r-0 border-surface-300 dark:border-surface-600 px-1.5 py-1 ${isSunOrHoliday ? 'bg-red-50/60 dark:bg-red-900/15' :
                                isToday ? 'bg-primary-50 dark:bg-primary-900/25' :
                                    dow === 6 ? 'bg-blue-50/40 dark:bg-blue-900/10' : ''
                                }`}>
                                {/* 날짜 */}
                                <div className={`text-base font-bold mb-1 ${isSunOrHoliday ? 'text-red-500' :
                                    dow === 6 ? 'text-blue-500' :
                                        'text-surface-800 dark:text-surface-200'
                                    }`}>
                                    {day}
                                    {isToday && <span className="ml-1 text-[9px] font-normal text-primary-500">오늘</span>}
                                </div>

                                {/* 팀별 직원 */}
                                {data.map((td, ti) => {
                                    const emps = td.roster.employees.filter(e => e.days[dayIdx]?.code);
                                    if (emps.length === 0) return null;
                                    return (
                                        <div key={td.teamId} className={ti > 0 ? 'mt-1 pt-1 border-t border-surface-200 dark:border-surface-700' : ''}>
                                            {emps.map(emp => {
                                                const code = emp.days[dayIdx].code;
                                                return (
                                                    <div key={emp.employeeId} className="flex items-center gap-1 mb-0.5">
                                                        <span className="text-sm text-surface-600 dark:text-surface-400 w-[40px] truncate shrink-0">{emp.employeeName.slice(0, 3)}</span>
                                                        <span className={`text-sm font-bold rounded-sm px-1.5 py-0.5 ${getCodeColor(code)}`}>{code}</span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            ))}
        </div>
    );
}

/* ═══════════════════ 가산수당 통합 뷰 ═══════════════════ */
function PremiumView({ data, year, month, viewTitle }: {
    data: TeamRosterData[]; year: number; month: number; viewTitle: string;
}) {
    // 팀별 합계
    const teamTotals = useMemo(() => {
        return data.map(td => {
            const emps = td.roster.employees.map(e => {
                const s = td.settlements.get(e.employeeId);
                return {
                    name: e.employeeName,
                    totalWork: s?.totalWorkHours ?? 0,
                    totalNight: s?.totalNightHours ?? 0,
                    overtime: s?.premiumPay.overtime ?? 0,
                    night: s?.premiumPay.nightWork ?? 0,
                    s1: s?.premiumPay.s1 ?? 0,
                    holUnder8: s?.premiumPay.holidayUnder8 ?? 0,
                    holOver8: s?.premiumPay.holidayOver8 ?? 0,
                    s2: s?.premiumPay.s2 ?? 0,
                    s3: s?.premiumPay.s3 ?? 0,
                    hourlyWage: td.settings.hourlyWage,
                };
            });
            return { teamName: td.teamName, emps };
        });
    }, [data]);

    const fmt = (n: number) => n === 0 ? '-' : n.toFixed(1);
    const fmtWon = (n: number) => n === 0 ? '-' : Math.round(n).toLocaleString();

    return (
        <div className="glass-card overflow-x-auto">
            <div className="print-only print-header">{year}년 {month}월 가산수당 통합표 ({viewTitle})</div>
            <table className="w-full text-xs border-collapse">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="px-2 py-2 text-left font-medium sticky left-0 bg-surface-50 dark:bg-surface-800 z-10 min-w-[50px] border-r border-surface-200 dark:border-surface-700">팀</th>
                        <th className="px-2 py-2 text-left font-medium sticky left-[50px] bg-surface-50 dark:bg-surface-800 z-10 min-w-[60px] border-r border-surface-200 dark:border-surface-700">이름</th>
                        <th className="px-2 py-2 text-center min-w-[52px]">총근로</th>
                        <th className="px-2 py-2 text-center min-w-[52px]">야간(b)</th>
                        <th className="px-2 py-2 text-center min-w-[52px]">연장(a)</th>
                        <th className="px-2 py-2 text-center min-w-[52px] bg-amber-50 dark:bg-amber-900/20 font-bold text-amber-700 dark:text-amber-400">S1</th>
                        <th className="px-2 py-2 text-center min-w-[52px]">휴≤8(c)</th>
                        <th className="px-2 py-2 text-center min-w-[52px]">휴&gt;8(d)</th>
                        <th className="px-2 py-2 text-center min-w-[52px] bg-orange-50 dark:bg-orange-900/20 font-bold text-orange-700 dark:text-orange-400">S2</th>
                        <th className="px-2 py-2 text-center min-w-[52px] bg-red-50 dark:bg-red-900/20 font-bold text-red-700 dark:text-red-400">S3</th>
                        <th className="px-2 py-2 text-center min-w-[72px] bg-green-50 dark:bg-green-900/20 font-bold text-green-700 dark:text-green-400">금액(원)</th>
                    </tr>
                </thead>
                <tbody>
                    {teamTotals.map((tt, teamIdx) => (
                        <Fragment key={teamIdx}>{tt.emps.map((e, empIdx) => (
                            <tr key={`${teamIdx}-${empIdx}`} className={`hover:bg-surface-50 dark:hover:bg-surface-800/30 ${empIdx === 0 && teamIdx > 0 ? 'border-t-2 border-primary-300 dark:border-primary-700' : ''}`}>
                                {empIdx === 0 && (
                                    <td rowSpan={tt.emps.length} className="px-2 py-1 font-bold text-primary-600 dark:text-primary-400 sticky left-0 bg-white dark:bg-surface-900 z-10 border-r border-surface-200 dark:border-surface-700 align-top">
                                        {tt.teamName}
                                    </td>
                                )}
                                <td className="px-2 py-1 font-medium text-surface-900 dark:text-surface-100 sticky left-[50px] bg-white dark:bg-surface-900 z-10 border-r border-surface-200 dark:border-surface-700 whitespace-nowrap">{e.name}</td>
                                <td className="px-2 py-1 text-center tabular-nums">{fmt(e.totalWork)}</td>
                                <td className="px-2 py-1 text-center tabular-nums">{fmt(e.night)}</td>
                                <td className="px-2 py-1 text-center tabular-nums">{fmt(e.overtime)}</td>
                                <td className="px-2 py-1 text-center tabular-nums font-bold bg-amber-50/50 dark:bg-amber-900/10 text-amber-700 dark:text-amber-400">{fmt(e.s1)}</td>
                                <td className="px-2 py-1 text-center tabular-nums">{fmt(e.holUnder8)}</td>
                                <td className="px-2 py-1 text-center tabular-nums">{fmt(e.holOver8)}</td>
                                <td className="px-2 py-1 text-center tabular-nums font-bold bg-orange-50/50 dark:bg-orange-900/10 text-orange-700 dark:text-orange-400">{fmt(e.s2)}</td>
                                <td className="px-2 py-1 text-center tabular-nums font-bold bg-red-50/50 dark:bg-red-900/10 text-red-700 dark:text-red-400">{fmt(e.s3)}</td>
                                <td className="px-2 py-1 text-center tabular-nums font-bold bg-green-50/50 dark:bg-green-900/10 text-green-700 dark:text-green-400">
                                    {e.hourlyWage ? fmtWon(e.s3 * e.hourlyWage) : '-'}
                                </td>
                            </tr>
                        ))}</Fragment>
                    ))}

                    {/* 전체 합계 행 */}
                    {teamTotals.length > 0 && (() => {
                        const totals = teamTotals.flatMap(tt => tt.emps);
                        const sum = (fn: (e: typeof totals[0]) => number) => totals.reduce((a, e) => a + fn(e), 0);
                        return (
                            <tr className="border-t-2 border-surface-300 dark:border-surface-600 bg-surface-50 dark:bg-surface-800 font-bold">
                                <td className="px-2 py-2 sticky left-0 bg-surface-50 dark:bg-surface-800 z-10 border-r border-surface-200 dark:border-surface-700" colSpan={2}>합계 ({totals.length}명)</td>
                                <td className="px-2 py-2 text-center tabular-nums">{fmt(sum(e => e.totalWork))}</td>
                                <td className="px-2 py-2 text-center tabular-nums">{fmt(sum(e => e.night))}</td>
                                <td className="px-2 py-2 text-center tabular-nums">{fmt(sum(e => e.overtime))}</td>
                                <td className="px-2 py-2 text-center tabular-nums text-amber-700 dark:text-amber-400">{fmt(sum(e => e.s1))}</td>
                                <td className="px-2 py-2 text-center tabular-nums">{fmt(sum(e => e.holUnder8))}</td>
                                <td className="px-2 py-2 text-center tabular-nums">{fmt(sum(e => e.holOver8))}</td>
                                <td className="px-2 py-2 text-center tabular-nums text-orange-700 dark:text-orange-400">{fmt(sum(e => e.s2))}</td>
                                <td className="px-2 py-2 text-center tabular-nums text-red-700 dark:text-red-400">{fmt(sum(e => e.s3))}</td>
                                <td className="px-2 py-2 text-center tabular-nums text-green-700 dark:text-green-400">
                                    {fmtWon(totals.reduce((a, e) => a + (e.hourlyWage ? e.s3 * e.hourlyWage : 0), 0))}
                                </td>
                            </tr>
                        );
                    })()}
                </tbody>
            </table>
        </div>
    );
}
