import { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import { getRoster, getOrgSettings, subscribeEmployeesByTeam } from '../../lib/firestore';
import { calculateMonthlySettlement, buildShiftMap, getCodeHours, type SettlementResult } from '../../lib/settlementCalc';
import { formatYearMonth } from '../../lib/dateUtils';
import type { MonthlyRoster, OrgSettings, Employee } from '../../types';
import OvertimeOrderForm from './forms/OvertimeOrderForm';
import Form1Table from './forms/Form1Table';
import Form2Table from './forms/Form2Table';
import AgreementForm from './forms/AgreementForm';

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
        const prefix = formatYearMonth(year, month);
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
        // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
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

    const handleExcel = async () => {
        if (!roster) return;
        // xlsx는 무거워서(≈140KB gzip) 내보내기 실행 시점에만 로드
        const XLSX = await import('xlsx');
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
