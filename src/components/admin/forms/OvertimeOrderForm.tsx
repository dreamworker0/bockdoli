import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../../hooks/useAuth';
import useHolidays from '../../../hooks/useHolidays';
import { getRoster } from '../../../lib/firestore';
import { buildShiftMap } from '../../../lib/settlementCalc';
import { formatYearMonth } from '../../../lib/dateUtils';
import type { MonthlyRoster, OrgSettings, ShiftType } from '../../../types';

// ── 서식1 명령서: 시간외(연장·휴일)근무 명령서 ──
export default function OvertimeOrderForm({ teamName, year, month, roster, shiftMap, settings, approvalLine, teams, teamId, onTeamChange: _onTeamChange, onYearChange, onMonthChange }: {
    teamName: string; year: number; month: number;
    roster: MonthlyRoster; shiftMap: Record<string, ShiftType>; settings: OrgSettings;
    approvalLine: string[];
    teams: { id: string; name: string }[]; teamId: string;
    onTeamChange: (id: string) => void; onYearChange: (y: number) => void; onMonthChange: (m: number) => void;
}) {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const [inputDay, setInputDay] = useState(1);
    const daysInMonth = new Date(year, month, 0).getDate();

    // 여러 팀 선택 상태
    const [selectedTeamIds, setSelectedTeamIds] = useState<Set<string>>(new Set([teamId]));
    // 추가 팀의 roster 데이터
    const [extraRosters, setExtraRosters] = useState<Map<string, MonthlyRoster>>(new Map());
    const [extraShiftTypes, setExtraShiftTypes] = useState<Map<string, ShiftType[]>>(new Map());

    // 메인 팀 변경 시 선택 목록 동기화
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
        setSelectedTeamIds(prev => {
            const next = new Set(prev);
            next.add(teamId);
            return next;
        });
    }, [teamId]);

    // 선택된 추가 팀의 roster 로드
    useEffect(() => {
        if (!orgId) return;
        const otherTeamIds = [...selectedTeamIds].filter(id => id !== teamId);
        // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
        if (otherTeamIds.length === 0) { setExtraRosters(new Map()); setExtraShiftTypes(new Map()); return; }

        Promise.all(otherTeamIds.map(async (tid) => {
            const [r, sts] = await Promise.all([
                getRoster(orgId, tid, year, month),
                import('../../../lib/firestore/shiftTypes').then(m => m.getShiftTypes(orgId, tid)),
            ]);
            return { tid, roster: r, shiftTypes: sts };
        })).then(results => {
            const rMap = new Map<string, MonthlyRoster>();
            const sMap = new Map<string, ShiftType[]>();
            for (const { tid, roster: r, shiftTypes: sts } of results) {
                if (r) rMap.set(tid, r);
                if (sts) sMap.set(tid, sts);
            }
            setExtraRosters(rMap);
            setExtraShiftTypes(sMap);
        });
    }, [orgId, selectedTeamIds, teamId, year, month]);

    const handleToggleTeam = (tid: string) => {
        setSelectedTeamIds(prev => {
            const next = new Set(prev);
            if (next.has(tid)) {
                if (next.size > 1) next.delete(tid); // 최소 1팀 유지
            } else {
                next.add(tid);
            }
            return next;
        });
    };

    // 공휴일 정보
    const { holidays: allHolidays } = useHolidays(year);
    const holidayDays = useMemo(() => {
        const prefix = formatYearMonth(year, month);
        return new Set(allHolidays.filter(h => h.date.startsWith(prefix)).map(h => parseInt(h.date.split('-')[2], 10)));
    }, [year, month, allHolidays]);

    // 주휴일 인덱스
    const WEEK_DAYS_LIST = ['일', '월', '화', '수', '목', '금', '토'];
    const weeklyHolidayIdx = WEEK_DAYS_LIST.indexOf(settings.weeklyHoliday?.charAt(0) || '일');

    // 선택된 날짜의 모든 팀 직원 연장/휴일 근로 데이터
    const employeeOvertimeData = useMemo(() => {
        const dayIdx = inputDay - 1;
        const date = new Date(year, month - 1, inputDay);
        const dow = date.getDay();
        const isHoliday = holidayDays.has(inputDay) || dow === weeklyHolidayIdx;

        const allData: {
            teamName: string; name: string;
            otStart: string; otEnd: string; otHours: number;
            hdStart: string; hdEnd: string; hdHours: number;
            shiftName: string;
        }[] = [];

        // 헬퍼: 팀의 직원 데이터 추출
        const processTeam = (tRoster: MonthlyRoster, tShiftMap: Record<string, ShiftType>, tName: string) => {
            for (const emp of tRoster.employees) {
                const cell = emp.days[dayIdx];
                const code = cell?.code || '';
                const st = tShiftMap[code];
                if (!st || !code) continue;

                const override = tRoster.hourOverrides?.[emp.employeeId]?.[dayIdx];
                const actualHours = override?.actualWorkHours ?? st.actualWorkHours ?? 0;
                const startTime = override?.startTime ?? st.startTime;
                const endTime = override?.endTime ?? st.endTime;

                // 연장근로 = 실근로 - 8h
                const overtimeHours = Math.max(0, actualHours - 8);
                // 휴일근로 = 휴일에 근무한 시간 전체
                const holidayHours = isHoliday && actualHours > 0 ? actualHours : 0;

                if (overtimeHours > 0 || holidayHours > 0) {
                    allData.push({
                        teamName: tName,
                        name: emp.employeeName,
                        otStart: overtimeHours > 0 ? startTime : '',
                        otEnd: overtimeHours > 0 ? endTime : '',
                        otHours: overtimeHours,
                        hdStart: holidayHours > 0 ? startTime : '',
                        hdEnd: holidayHours > 0 ? endTime : '',
                        hdHours: holidayHours,
                        shiftName: st.name,
                    });
                }
            }
        };

        // 메인 팀
        if (selectedTeamIds.has(teamId)) {
            processTeam(roster, shiftMap, teamName);
        }

        // 추가 팀
        for (const [tid, r] of extraRosters) {
            if (!selectedTeamIds.has(tid)) continue;
            const sts = extraShiftTypes.get(tid) || [];
            const tMap = buildShiftMap(sts);
            const tName = teams.find(t => t.id === tid)?.name || '';
            processTeam(r, tMap, tName);
        }

        return allData;
    }, [roster, shiftMap, inputDay, year, month, teamId, teamName, selectedTeamIds, extraRosters, extraShiftTypes, holidayDays, weeklyHolidayIdx, teams]);

    const borderClass = 'border border-surface-300 dark:border-surface-600';
    const cellClass = `${borderClass} px-2 py-1.5 text-sm`;
    const headerCellClass = `${borderClass} px-2 py-1.5 text-sm font-semibold text-center bg-surface-50 dark:bg-surface-800`;

    const selectBase = 'bg-transparent border-b-2 border-surface-300 dark:border-surface-500 focus:border-primary-500 dark:focus:border-primary-400 outline-hidden text-center transition-colors cursor-pointer text-sm py-0.5 font-medium text-surface-900 dark:text-surface-100 print:border-none print:p-0 print:appearance-none print:font-bold';

    // 선택된 팀 이름들
    const selectedTeamNames = teams.filter(t => selectedTeamIds.has(t.id)).map(t => t.name).join(', ');

    return (
        <div className="max-w-4xl mx-auto space-y-5 print:space-y-4 print:text-black">
            {/* ── 팀 선택 (멀티) - 화면에서만 ── */}
            {teams.length > 1 && (
                <div className="flex flex-wrap gap-2 items-center screen-only">
                    <span className="text-xs font-medium text-surface-500 dark:text-surface-400">팀 선택:</span>
                    {teams.map(t => (
                        <label key={t.id} className="flex items-center gap-1.5 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={selectedTeamIds.has(t.id)}
                                onChange={() => handleToggleTeam(t.id)}
                                className="w-4 h-4 rounded-sm border-surface-300 text-primary-600 focus:ring-primary-500"
                            />
                            <span className="text-sm text-surface-700 dark:text-surface-200">{t.name}</span>
                        </label>
                    ))}
                </div>
            )}

            {/* ── 헤더: 팀명, 날짜, 제목 ── */}
            <div className="space-y-3">
                {/* 상단: 팀명(좌) */}
                <div className="flex items-baseline gap-2 text-sm">
                    <span className="font-semibold text-surface-700 dark:text-surface-200 print:text-black">팀명</span>
                    <span className="font-bold text-surface-900 dark:text-surface-100 print:text-black">{selectedTeamNames}</span>
                </div>

                {/* 날짜 + 제목 — 한 줄 */}
                <div className="flex items-center gap-4 flex-wrap">
                    <div className="flex items-center gap-0.5 text-sm text-surface-700 dark:text-surface-200 print:text-black">
                        <select value={year} onChange={e => onYearChange(Number(e.target.value))} className={`${selectBase} w-20`}>
                            {[year - 1, year, year + 1].map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                        <span>년</span>
                        <select value={month} onChange={e => onMonthChange(Number(e.target.value))} className={`${selectBase} w-14`}>
                            {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                        </select>
                        <span>월</span>
                        <button
                            onClick={() => {
                                if (inputDay > 1) {
                                    setInputDay(inputDay - 1);
                                } else {
                                    // 이전 월 마지막 날로
                                    const prevMonth = month === 1 ? 12 : month - 1;
                                    const prevYear = month === 1 ? year - 1 : year;
                                    const prevLastDay = new Date(prevYear, prevMonth, 0).getDate();
                                    onYearChange(prevYear);
                                    onMonthChange(prevMonth);
                                    setInputDay(prevLastDay);
                                }
                            }}
                            className="p-1 rounded-sm hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors screen-only"
                            title="이전 날"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
                        </button>
                        <select value={inputDay} onChange={e => setInputDay(Number(e.target.value))} className={`${selectBase} w-14`}>
                            {Array.from({ length: daysInMonth }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                        </select>
                        <button
                            onClick={() => {
                                if (inputDay < daysInMonth) {
                                    setInputDay(inputDay + 1);
                                } else {
                                    // 다음 월 1일로
                                    const nextMonth = month === 12 ? 1 : month + 1;
                                    const nextYear = month === 12 ? year + 1 : year;
                                    onYearChange(nextYear);
                                    onMonthChange(nextMonth);
                                    setInputDay(1);
                                }
                            }}
                            className="p-1 rounded-sm hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors screen-only"
                            title="다음 날"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                        </button>
                        <span>일</span>
                    </div>
                    <h2 className="text-xl font-bold text-surface-900 dark:text-surface-100 tracking-wide print:text-black">
                        시간외(연장·휴일)근무 명령서
                    </h2>
                </div>
            </div>

            {/* ── 결재란 ── */}
            <table className={`border-collapse ml-auto approval-table ${borderClass}`}>
                <tbody>
                    <tr>
                        <td rowSpan={2} className={`${headerCellClass} w-12 align-middle`}>
                            <div className="flex flex-col items-center leading-tight">
                                <span>결</span><span>재</span>
                            </div>
                        </td>
                        {approvalLine.map(title => (
                            <th key={title} className={`${headerCellClass} w-24`}>{title}</th>
                        ))}
                    </tr>
                    <tr>
                        {approvalLine.map(title => (
                            <td key={title} className={`${cellClass} h-16`}></td>
                        ))}
                    </tr>
                </tbody>
            </table>

            {/* ── 본문 테이블 ── */}
            <table className="w-full border-collapse">
                <thead>
                    <tr>
                        <th rowSpan={2} className={`${headerCellClass} w-16`}>이름</th>
                        <th colSpan={3} className={headerCellClass}>연장근로</th>
                        <th colSpan={3} className={headerCellClass}>휴일근로</th>
                        <th rowSpan={2} className={headerCellClass}>업무</th>
                    </tr>
                    <tr>
                        <th className={`${headerCellClass} w-16`}>시작</th>
                        <th className={`${headerCellClass} w-16`}>종료</th>
                        <th className={`${headerCellClass} w-14`}>시간</th>
                        <th className={`${headerCellClass} w-16`}>시작</th>
                        <th className={`${headerCellClass} w-16`}>종료</th>
                        <th className={`${headerCellClass} w-14`}>시간</th>
                    </tr>
                </thead>
                <tbody>
                    {employeeOvertimeData.length === 0 ? (
                        <tr>
                            <td colSpan={8} className={`${cellClass} text-center text-surface-400 py-4`}>
                                해당 날짜에 연장/휴일 근무자가 없습니다.
                            </td>
                        </tr>
                    ) : (
                        employeeOvertimeData.map((emp, i) => (
                            <tr key={i}>
                                <td className={`${cellClass} text-center font-medium`}>{emp.name}</td>
                                <td className={`${cellClass} text-center tabular-nums`}>{emp.otStart}</td>
                                <td className={`${cellClass} text-center tabular-nums`}>{emp.otEnd}</td>
                                <td className={`${cellClass} text-center tabular-nums`}>{emp.otHours > 0 ? emp.otHours.toFixed(1) : ''}</td>
                                <td className={`${cellClass} text-center tabular-nums`}>{emp.hdStart}</td>
                                <td className={`${cellClass} text-center tabular-nums`}>{emp.hdEnd}</td>
                                <td className={`${cellClass} text-center tabular-nums`}>{emp.hdHours > 0 ? emp.hdHours.toFixed(1) : ''}</td>
                                <td className={cellClass}>{emp.shiftName}</td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
    );
}
