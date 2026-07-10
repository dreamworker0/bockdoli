import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import useRoster from '../../hooks/useRoster';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import useOrgSettings from '../../hooks/useOrgSettings';
import { subscribeEmployeesByTeam, createSharedLink, subscribeTeams, getActivePattern, getLastRosterDate, getRoster } from '../../lib/firestore';
import { validateRoster } from '../../lib/validators';
import MonthPicker from '../common/MonthPicker';
import CycleGenerateDialog from './CycleGenerateDialog';
import type { Employee, HourOverride, ValidationResult, Team, Pattern } from '../../types';

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

export default function MonthlyRosterPage() {
    const { teamId: paramTeamId } = useParams<{ teamId: string }>();
    const { user, userData } = useAuth();
    const navigate = useNavigate();
    const orgId = userData?.organizationId;

    // 팀 선택 (사이드바 메뉴에서 직접 접근 시)
    const [teams, setTeams] = useState<Team[]>([]);
    const [selectedTeamId, setSelectedTeamId] = useState<string>('');
    const teamId = paramTeamId || selectedTeamId;

    useEffect(() => {
        if (paramTeamId || !orgId) return;
        const unsub = subscribeTeams(orgId, (data) => {
            setTeams(data);
            if (data.length > 0 && !selectedTeamId) {
                setSelectedTeamId(data[0].id);
            }
        });
        return unsub;
    }, [orgId, paramTeamId, selectedTeamId]);

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);

    const { roster, loading, saving, hasChanges, loadRoster, generateCycleRoster, editCell, setHourOverride, save } = useRoster(orgId, teamId, user?.uid, (userData?.name || user?.displayName) as string | undefined);
    const { shiftTypes } = useShiftTypes(orgId, teamId);
    const { getMonthDays } = useHolidays(year);
    const { settings } = useOrgSettings(orgId);
    const [employees, setEmployees] = useState<Employee[]>([]);

    // HourOverride dialog
    const [overrideTarget, setOverrideTarget] = useState<{ empIdx: number; empId: string; empName: string; dayIdx: number } | null>(null);
    const [overrideForm, setOverrideForm] = useState<HourOverride>({});

    // 공유 링크
    const [shareUrl, setShareUrl] = useState('');

    // 주기 생성 다이얼로그
    const [showCycleDialog, setShowCycleDialog] = useState(false);
    const [activePattern, setActivePattern] = useState<Pattern | null>(null);

    // 위저드에서 넘어온 경우 자동 오픈
    const [searchParams, setSearchParams] = useSearchParams();
    useEffect(() => {
        if (searchParams.get('openCycleGen') === 'true') {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from URL param
            setShowCycleDialog(true);
            searchParams.delete('openCycleGen');
            setSearchParams(searchParams, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    // 직원 구독
    useEffect(() => {
        if (!orgId || !teamId) return;
        const unsub = subscribeEmployeesByTeam(orgId, teamId, setEmployees);
        return unsub;
    }, [orgId, teamId]);

    // 마지막 근무표 종료일의 다음날 (자동 시작일)
    const [lastRosterEndDate, setLastRosterEndDate] = useState<string | undefined>();

    // 활성 패턴 로드 + 마지막 근무표 날짜 로드
    useEffect(() => {
        if (!orgId || !teamId) return;
        getActivePattern(orgId, teamId).then(p => setActivePattern(p));
        getLastRosterDate(orgId, teamId).then(date => {
            if (date) setLastRosterEndDate(date);
        });
    }, [orgId, teamId]);

    // 월 변경 시 로드
    useEffect(() => {
        loadRoster(year, month);
    }, [year, month, loadRoster]);

    // 전월 말 근무코드 꼬리 (월 경계 연속근무·휴식 검증용)
    const [prevMonthTails, setPrevMonthTails] = useState<Record<string, string[]>>({});
    useEffect(() => {
        if (!orgId || !teamId) return;
        let cancelled = false;
        const prevYear = month === 1 ? year - 1 : year;
        const prevMonth = month === 1 ? 12 : month - 1;
        getRoster(orgId, teamId, prevYear, prevMonth).then(prev => {
            if (cancelled) return;
            if (!prev) { setPrevMonthTails({}); return; }
            const tails: Record<string, string[]> = {};
            for (const emp of prev.employees) {
                tails[emp.employeeId] = emp.days.slice(-6).map(d => d.code || '');
            }
            setPrevMonthTails(tails);
        }).catch(() => setPrevMonthTails({}));
        return () => { cancelled = true; };
    }, [orgId, teamId, year, month]);

    const daysInMonth = new Date(year, month, 0).getDate();
    const holidayDays = new Set(getMonthDays(month));
    const holidayDaysArr = getMonthDays(month);
    const shiftCodes = shiftTypes.map(st => st.code);

    // ── 검증 실행 ──
    const validationResults = useMemo<ValidationResult[]>(() => {
        if (!roster || shiftTypes.length === 0) return [];
        try {
            return validateRoster({
                roster,
                shiftTypes,
                settings,
                holidayDays: holidayDaysArr,
                prevMonthTails,
            });
        } catch (e) {
            console.warn('검증 실행 오류:', e);
            return [];
        }
    }, [roster, shiftTypes, settings, holidayDaysArr, prevMonthTails]);

    // 셀별 경고 매핑: (empIdx, dayIdx) → ValidationResult[]
    const cellWarnings = useMemo(() => {
        const map = new Map<string, ValidationResult[]>();
        for (const r of validationResults) {
            if (r.employeeIndex != null && r.dayIndex != null) {
                const key = `${r.employeeIndex}-${r.dayIndex}`;
                if (!map.has(key)) map.set(key, []);
                map.get(key)!.push(r);
            }
        }
        return map;
    }, [validationResults]);

    // 직원별 경고 (주차별 경고 등 dayIndex 없는 것)
    const empWarnings = useMemo(() => {
        const map = new Map<number, ValidationResult[]>();
        for (const r of validationResults) {
            if (r.employeeIndex != null && r.dayIndex == null) {
                if (!map.has(r.employeeIndex)) map.set(r.employeeIndex, []);
                map.get(r.employeeIndex)!.push(r);
            }
        }
        return map;
    }, [validationResults]);

    // 경고 요약 카운트
    const errorCount = validationResults.filter(r => r.level === 'error').length;
    const warningCount = validationResults.filter(r => r.level === 'warning').length;
    const infoCount = validationResults.filter(r => r.level === 'info').length;
    const [showWarningDetail, setShowWarningDetail] = useState(false);

    // 월 이동
    const handleMonthChange = (y: number, m: number) => {
        setYear(y);
        setMonth(m);
    };

    // 요일 계산
    const getDayOfWeek = (day: number) => {
        return new Date(year, month - 1, day).getDay();
    };

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="space-y-4">
            {/* 헤더 */}
            <div className="flex items-center justify-between flex-wrap gap-3">
                {/* 왼쪽: 뒤로가기/팀선택 + 제목 */}
                <div className="flex items-center gap-3 min-w-[180px]">
                    {paramTeamId ? (
                        <button onClick={() => navigate(`/admin/teams/${teamId}`)} className="btn-icon" aria-label="뒤로 가기">
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                            </svg>
                        </button>
                    ) : teams.length > 1 && (
                        <select
                            value={selectedTeamId}
                            onChange={e => setSelectedTeamId(e.target.value)}
                            className="input-field text-sm py-1.5 pr-8"
                        >
                            {teams.map(t => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                        </select>
                    )}
                    <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 whitespace-nowrap">
                        {!paramTeamId && teams.length <= 1 && teams[0]?.name ? `${teams[0].name} ` : ''}월간 근무표
                    </h1>
                </div>

                {/* 가운데: 년/월 네비게이션 */}
                <MonthPicker year={year} month={month} onChange={handleMonthChange} />

                {/* 오른쪽: 액션 버튼들 */}
                <div className="flex items-center gap-2 min-w-[180px] justify-end">
                    <button
                        onClick={() => setShowCycleDialog(true)}
                        className="btn-secondary text-sm"
                        disabled={loading}
                    >
                        자동생성
                    </button>
                    {hasChanges && (
                        <button onClick={save} disabled={saving} className="btn-primary text-sm">
                            {saving ? '저장 중...' : '저장'}
                        </button>
                    )}
                    {roster && (
                        <button
                            onClick={async () => {
                                if (!orgId || !teamId || !userData?.id) return;
                                const link = await createSharedLink(orgId, teamId, year, month, userData.id);
                                const url = `${window.location.origin}/shared/${link.id}`;
                                setShareUrl(url);
                                try { await navigator.clipboard.writeText(url); } catch { /* clipboard not available */ }
                            }}
                            className="btn-secondary text-sm flex items-center gap-1"
                            title="공유 링크 생성"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z" />
                            </svg>
                            공유
                        </button>
                    )}
                </div>
            </div>

            {shareUrl && (
                <div className="glass-card p-3 flex items-center gap-2 text-sm">
                    <svg className="w-4 h-4 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
                    <span className="text-surface-600 dark:text-surface-300 truncate">{shareUrl}</span>
                    <button onClick={() => { navigator.clipboard.writeText(shareUrl); }} className="btn-icon text-xs" aria-label="링크 복사">복사</button>
                    <button onClick={() => setShareUrl('')} className="btn-icon text-xs text-surface-400" aria-label="닫기">✕</button>
                </div>
            )}


            {!roster ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-5xl mb-4">📅</div>
                    <p className="text-surface-500 dark:text-surface-400 mb-4">
                        {year}년 {month}월 근무표가 없습니다.
                    </p>
                    <button
                        onClick={() => setShowCycleDialog(true)}
                        className="btn-primary"
                    >
                        패턴 기반 자동 생성
                    </button>
                </div>
            ) : (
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
                                                    onDoubleClick={() => {
                                                        const empId = emp.employeeId;
                                                        const existing = roster.hourOverrides?.[empId]?.[dayIdx];
                                                        setOverrideForm(existing || {});
                                                        setOverrideTarget({ empIdx, empId, empName: emp.employeeName, dayIdx });
                                                    }}
                                                    title={warnTitle}
                                                >
                                                    <select
                                                        value={cell.code}
                                                        onChange={e => editCell(empIdx, dayIdx, e.target.value)}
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
            )}

            {/* 검증 경고 배너 (하단) */}
            {roster && validationResults.length > 0 && (
                <div
                    className={`rounded-lg p-3 text-sm cursor-pointer transition-colors ${errorCount > 0
                        ? 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800'
                        : warningCount > 0
                            ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800'
                            : 'bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800'
                        }`}
                    onClick={() => setShowWarningDetail(v => !v)}
                >
                    <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-medium text-surface-900 dark:text-surface-100">
                            근무표 검증 결과
                        </span>
                        {errorCount > 0 && (
                            <span className="flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                                🔴 법적 위반 {errorCount}건
                            </span>
                        )}
                        {warningCount > 0 && (
                            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                🟡 권장 위반 {warningCount}건
                            </span>
                        )}
                        {infoCount > 0 && (
                            <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                                🔵 정보 {infoCount}건
                            </span>
                        )}
                        <span className="text-surface-400 text-xs ml-auto">
                            {showWarningDetail ? '▲ 접기' : '▼ 상세보기'}
                        </span>
                    </div>
                    {showWarningDetail && (
                        <div className="mt-3 space-y-1 max-h-48 overflow-y-auto">
                            {validationResults.map((r, i) => (
                                <div
                                    key={i}
                                    className={`flex items-start gap-2 text-xs py-0.5 ${r.level === 'error' ? 'text-red-700 dark:text-red-300' :
                                        r.level === 'warning' ? 'text-amber-700 dark:text-amber-300' :
                                            'text-blue-700 dark:text-blue-300'
                                        }`}
                                >
                                    <span className="flex-shrink-0">
                                        {r.level === 'error' ? '⚠️' : r.level === 'warning' ? '⚡' : '💡'}
                                    </span>
                                    <span>
                                        {r.employeeIndex != null && roster.employees[r.employeeIndex] && (
                                            <strong>{roster.employees[r.employeeIndex].employeeName}: </strong>
                                        )}
                                        {r.message}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* 범례 */}
            {roster && (
                <div className="flex flex-wrap gap-4 text-xs text-surface-500 dark:text-surface-400">
                    <span className="flex items-center gap-1">
                        <span className="w-4 h-4 rounded bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800" />
                        공휴일/일요일
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="w-4 h-4 rounded bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800" />
                        토요일
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="w-4 h-4 rounded bg-amber-100 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700" />
                        수동 변경됨
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-red-500" />
                        법적 위반
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        권장 위반
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="w-4 h-4 rounded bg-purple-50 dark:bg-purple-900/20 border border-purple-300 dark:border-purple-700" />
                        시간 가감
                    </span>
                </div>
            )}

            {/* HourOverride 다이얼로그 */}
            {overrideTarget && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setOverrideTarget(null)}>
                    <div className="glass-card p-5 w-80 space-y-4" onClick={e => e.stopPropagation()}>
                        <h3 className="font-bold text-surface-900 dark:text-surface-100">
                            {overrideTarget.empName} — {overrideTarget.dayIdx + 1}일 시간 가감
                        </h3>
                        <div className="space-y-3">
                            <OverrideField label="실근로 (h)" value={overrideForm.actualWorkHours} onChange={v => setOverrideForm(f => ({ ...f, actualWorkHours: v }))} />
                            <OverrideField label="휴게 (h)" value={overrideForm.breakHours} onChange={v => setOverrideForm(f => ({ ...f, breakHours: v }))} />
                            <OverrideField label="야간 (h)" value={overrideForm.nightHours} onChange={v => setOverrideForm(f => ({ ...f, nightHours: v }))} />
                            <div>
                                <label className="block text-xs font-medium text-surface-500 mb-1">메모</label>
                                <input value={overrideForm.memo || ''} onChange={e => setOverrideForm(f => ({ ...f, memo: e.target.value }))} className="input-field w-full text-sm" placeholder="사유" />
                            </div>
                        </div>
                        <div className="flex gap-2 justify-end">
                            <button className="btn-secondary text-sm" onClick={() => {
                                // 기존 override 지우기
                                setHourOverride(overrideTarget.empId, overrideTarget.dayIdx, null);
                                setOverrideTarget(null);
                            }}>초기화</button>
                            <button className="btn-primary text-sm" onClick={() => {
                                // roster에 hourOverrides 저장 (save 시 함께 반영)
                                setHourOverride(overrideTarget.empId, overrideTarget.dayIdx, overrideForm);
                                setOverrideTarget(null);
                            }}>적용</button>
                        </div>
                    </div>
                </div>
            )}

            {/* 주기 생성 다이얼로그 */}
            <CycleGenerateDialog
                open={showCycleDialog}
                onClose={() => setShowCycleDialog(false)}
                onGenerate={async (startDate, cycleCount) => {
                    const savedMonths = await generateCycleRoster(employees, shiftTypes, startDate, cycleCount);
                    // 현재 보고있는 월 새로고침
                    const hasCurrentMonth = savedMonths.some(m => m.year === year && m.month === month);
                    if (hasCurrentMonth) {
                        loadRoster(year, month);
                    }
                    // 다음 시작일 갱신
                    const nextDate = await getLastRosterDate(orgId!, teamId);
                    if (nextDate) setLastRosterEndDate(nextDate);
                }}
                pattern={activePattern}
                employees={employees}
                shiftTypes={shiftTypes}
                loading={loading}
                lastRosterEndDate={lastRosterEndDate}
            />
        </div>
    );
}

function OverrideField({ label, value, onChange }: { label: string; value?: number; onChange: (v: number | undefined) => void }) {
    return (
        <div>
            <label className="block text-xs font-medium text-surface-500 mb-1">{label}</label>
            <input
                type="number"
                step="0.5"
                min="0"
                max="24"
                value={value ?? ''}
                onChange={e => onChange(e.target.value ? Number(e.target.value) : undefined)}
                className="input-field w-full text-sm"
                placeholder="자동"
            />
        </div>
    );
}
