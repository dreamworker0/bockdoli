import { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import { getRoster, getOrgSettings, subscribeEmployeesByTeam } from '../../lib/firestore';
import { calculateMonthlySettlement, buildShiftMap, getCodeHours, type SettlementResult } from '../../lib/settlementCalc';
import type { MonthlyRoster, OrgSettings, Employee, ShiftType } from '../../types';
import * as XLSX from 'xlsx';

type FormType = 'form1-1' | 'form1-2' | 'form2' | 'form3' | 'form4' | 'form5' | 'overtime-order';

const FORM_TABS: { key: FormType; label: string }[] = [
    { key: 'overtime-order', label: '서식1 명령서' },
    { key: 'form1-1', label: '서식1-표1' },
    { key: 'form1-2', label: '서식1-표2' },
    { key: 'form2', label: '서식2 정산표' },
    { key: 'form3', label: '서식3 연장합의' },
    { key: 'form4', label: '서식4 야간합의' },
    { key: 'form5', label: '서식5 휴일합의' },
];

export default function FormExport() {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams } = useTeams();

    const [selectedTeamId, setSelectedTeamId] = useState('');
    const teamId = selectedTeamId || teams[0]?.id;

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [activeForm, setActiveForm] = useState<FormType>('overtime-order');

    const { shiftTypes } = useShiftTypes(orgId, teamId);
    const { holidays: allHolidays } = useHolidays(year);
    const holidayDays = useMemo(() => {
        const prefix = `${year}-${String(month).padStart(2, '0')}`;
        return allHolidays
            .filter(h => h.date.startsWith(prefix))
            .map(h => parseInt(h.date.split('-')[2], 10));
    }, [year, month, allHolidays]);
    const holidayDaysKey = JSON.stringify(holidayDays);

    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [settings, setSettings] = useState<OrgSettings | null>(null);
    const [, setEmployees] = useState<Employee[]>([]);
    const [settlements, setSettlements] = useState<Map<string, SettlementResult>>(new Map());
    const [loading, setLoading] = useState(false);

    const printRef = useRef<HTMLDivElement>(null);

    // 데이터 로드
    useEffect(() => {
        if (!orgId || !teamId) return;
        const unsub = subscribeEmployeesByTeam(orgId, teamId, setEmployees);
        return unsub;
    }, [orgId, teamId]);

    useEffect(() => {
        if (!orgId || !teamId || shiftTypes.length === 0) return;
        setLoading(true);
        Promise.all([
            getRoster(orgId, teamId, year, month),
            getOrgSettings(orgId),
        ]).then(([r, s]) => {
            setRoster(r);
            setSettings(s);
            if (r && s) {
                const map = new Map<string, SettlementResult>();
                r.employees.forEach(emp => {
                    const codes = emp.days.map(d => d.code || '');
                    const result = calculateMonthlySettlement({
                        codes, year, month, shiftTypes,
                        settings: s as OrgSettings, holidayDays,
                    });
                    map.set(emp.employeeId, result);
                });
                setSettlements(map);
            }
        }).catch(console.error)
            .finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [orgId, teamId, year, month, shiftTypes, holidayDaysKey]);

    const daysInMonth = new Date(year, month, 0).getDate();
    const shiftMap = buildShiftMap(shiftTypes);
    const teamName = teams.find(t => t.id === teamId)?.name || '';

    const handlePrint = () => window.print();

    const handleExcel = () => {
        if (!roster) return;
        const wb = XLSX.utils.book_new();

        if (activeForm === 'overtime-order') {
            // 시간외(연장)근무 명령서
            const activeEmps = roster.employees
                .map(e => e.employeeName)
                .filter(name => name.trim() !== '');
            const headers = ['이름', '시작', '종료', '시간', '업무'];
            const rows = activeEmps.map(name => [name, '', '', '', '']);
            const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
            // 열 너비 설정
            ws['!cols'] = [
                { wch: 10 }, // 이름
                { wch: 10 }, // 시작
                { wch: 10 }, // 종료
                { wch: 8 },  // 시간
                { wch: 30 }, // 업무
            ];
            XLSX.utils.book_append_sheet(wb, ws, '시간외근무명령서');
        } else if (activeForm === 'form1-1' || activeForm === 'form1-2') {
            // 일일 근로시간 확인표
            const headers = ['직원', ...Array.from({ length: daysInMonth }, (_, i) => `${i + 1}일`), '합계'];
            const rows = roster.employees.map(emp => {
                const codes = emp.days.map(d => d.code || '');
                const hours = codes.map(c => getCodeHours(c, shiftMap, settings as OrgSettings).workHours);
                return [emp.employeeName, ...hours, hours.reduce((s, h) => s + h, 0)];
            });
            const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
            XLSX.utils.book_append_sheet(wb, ws, '일일근로시간');
        } else if (activeForm === 'form2') {
            // 정산표
            const headers = ['직원', '총근로', '연장', '야간', 'S1', '휴일8h이내', '휴일8h초과', 'S2', 'S3'];
            const rows = roster.employees.map(emp => {
                const s = settlements.get(emp.employeeId);
                if (!s) return [emp.employeeName, 0, 0, 0, 0, 0, 0, 0, 0];
                const p = s.premiumPay;
                return [emp.employeeName, s.totalWorkHours, p.overtime, p.nightWork, p.s1, p.holidayUnder8, p.holidayOver8, p.s2, p.s3];
            });
            const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
            XLSX.utils.book_append_sheet(wb, ws, '정산표');
        }

        XLSX.writeFile(wb, `${teamName}_${year}년${month}월_${activeForm}.xlsx`);
    };

    return (
        <div className="space-y-5">
            <div className="flex items-center gap-3 flex-wrap screen-only">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">서식 출력</h1>
                <div className="flex-1" />
                {teams.length > 1 && (
                    <select value={teamId} onChange={e => setSelectedTeamId(e.target.value)} className="input-field w-36 text-sm">
                        {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                )}
                <button onClick={handlePrint} className="btn-primary text-sm flex items-center gap-1">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m0 0a48.019 48.019 0 0 1 12.5 0m-12.5 0v-3.5A1.5 1.5 0 0 1 8.75 4h6.5A1.5 1.5 0 0 1 16.75 6v3.534" /></svg>
                    인쇄
                </button>
                <button onClick={handleExcel} className="btn-secondary text-sm flex items-center gap-1" disabled={!roster}>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                    엑셀
                </button>
            </div>

            {/* 서식 탭 */}
            <div className="flex gap-1 overflow-x-auto screen-only">
                {FORM_TABS.map(tab => (
                    <button
                        key={tab.key}
                        onClick={() => setActiveForm(tab.key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${activeForm === tab.key ? 'bg-primary-600 text-white' : 'bg-surface-100 dark:bg-surface-700 text-surface-600 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-600'}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-12"><div className="w-8 h-8 spinner" /></div>
            ) : !roster ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-4xl mb-3">🖨️</div>
                    <p className="text-surface-500 dark:text-surface-400">해당 월 근무표 데이터가 없습니다.</p>
                </div>
            ) : (
                <div ref={printRef}>

                    {activeForm === 'overtime-order' && (
                        <OvertimeOrderForm
                            teamName={teamName}
                            year={year} month={month}
                            roster={roster}
                            shiftMap={shiftMap}
                            settings={settings!}
                            approvalLine={settings?.approvalLine ?? ['팀장', '과장', '국장', '원장']}
                            teams={teams}
                            teamId={teamId}
                            onTeamChange={setSelectedTeamId}
                            onYearChange={setYear}
                            onMonthChange={setMonth}
                        />
                    )}
                    {(activeForm === 'form1-1' || activeForm === 'form1-2') && (
                        <Form1Table roster={roster} daysInMonth={daysInMonth} shiftMap={shiftMap} settings={settings!} holidayDays={new Set(holidayDays)} />
                    )}
                    {activeForm === 'form2' && (
                        <Form2Table roster={roster} settlements={settlements} />
                    )}
                    {(activeForm === 'form3' || activeForm === 'form4' || activeForm === 'form5') && (
                        <AgreementForm
                            type={activeForm === 'form3' ? '연장근로' : activeForm === 'form4' ? '야간근로' : '휴일근로'}
                            teamName={teamName}
                            year={year} month={month}
                            employees={roster.employees.map(e => e.employeeName)}
                        />
                    )}
                </div>
            )}
        </div>
    );
}

// ── 서식1: 일일 근로시간 확인표 ──
function Form1Table({ roster, daysInMonth, shiftMap, settings, holidayDays }: {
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

// ── 서식2: 월간 근로시간 정산표 ──
function Form2Table({ roster, settlements }: { roster: MonthlyRoster; settlements: Map<string, SettlementResult> }) {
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

// ── 서식3/4/5: 사전 합의서 ──
function AgreementForm({ type, teamName, year, month, employees }: {
    type: string; teamName: string; year: number; month: number; employees: string[];
}) {
    return (
        <div className="glass-card p-6 max-w-2xl mx-auto space-y-6">
            <h2 className="text-xl font-bold text-center text-surface-900 dark:text-surface-100">
                {type} 사전 합의서
            </h2>
            <div className="text-sm text-surface-600 dark:text-surface-300 space-y-2">
                <p><strong>부서:</strong> {teamName}</p>
                <p><strong>기간:</strong> {year}년 {month}월 1일 ~ {year}년 {month}월 {new Date(year, month, 0).getDate()}일</p>
            </div>

            <div className="text-sm text-surface-700 dark:text-surface-200 space-y-3">
                <p>아래 근로자는 근로기준법 제53조에 따라 {type}에 대해 사전 합의합니다.</p>
                {type === '연장근로' && <p>주 12시간을 초과하지 않는 범위 내에서 연장근로를 실시합니다.</p>}
                {type === '야간근로' && <p>22:00~06:00 사이 야간근로를 실시합니다.</p>}
                {type === '휴일근로' && <p>주휴일 및 공휴일에 근로를 실시합니다.</p>}
            </div>

            <table className="w-full text-sm border-collapse border border-surface-300 dark:border-surface-600">
                <thead>
                    <tr className="bg-surface-50 dark:bg-surface-800">
                        <th className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-center w-12">번호</th>
                        <th className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-left">성명</th>
                        <th className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-center w-24">서명</th>
                    </tr>
                </thead>
                <tbody>
                    {employees.map((name, i) => (
                        <tr key={i}>
                            <td className="border border-surface-300 dark:border-surface-600 px-3 py-2 text-center">{i + 1}</td>
                            <td className="border border-surface-300 dark:border-surface-600 px-3 py-2">{name}</td>
                            <td className="border border-surface-300 dark:border-surface-600 px-3 py-2 h-10"></td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="text-sm text-surface-500 dark:text-surface-400 mt-8 text-right">
                {year}년 {month}월 {'   '}일
            </div>
        </div>
    );
}

// ── 서식1 명령서: 시간외(연장·휴일)근무 명령서 ──
function OvertimeOrderForm({ teamName, year, month, roster, shiftMap, settings, approvalLine, teams, teamId, onTeamChange: _onTeamChange, onYearChange, onMonthChange }: {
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
        if (otherTeamIds.length === 0) { setExtraRosters(new Map()); setExtraShiftTypes(new Map()); return; }

        Promise.all(otherTeamIds.map(async (tid) => {
            const [r, sts] = await Promise.all([
                getRoster(orgId, tid, year, month),
                import('../../lib/firestore/shiftTypes').then(m => m.getShiftTypes(orgId, tid)),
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
        const prefix = `${year}-${String(month).padStart(2, '0')}`;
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

    const selectBase = 'bg-transparent border-b-2 border-surface-300 dark:border-surface-500 focus:border-primary-500 dark:focus:border-primary-400 outline-none text-center transition-colors cursor-pointer text-sm py-0.5 font-medium text-surface-900 dark:text-surface-100 print:border-none print:p-0 print:appearance-none print:font-bold';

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
                                className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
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
                            className="p-1 rounded hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors screen-only"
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
                            className="p-1 rounded hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors screen-only"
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
