import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import useRoster from '../../hooks/useRoster';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import useOrgSettings from '../../hooks/useOrgSettings';
import { subscribeEmployeesByTeam, createSharedLink, SHARED_LINK_VALID_DAYS, subscribeTeams, getActivePattern, getLastRosterDate, getRoster } from '../../lib/firestore';
import { validateRoster } from '../../lib/validators';
import { captureError } from '../../lib/sentry';
import MonthPicker from '../common/MonthPicker';
import CycleGenerateDialog from './CycleGenerateDialog';
import RosterTable from './roster/RosterTable';
import ValidationBanner from './roster/ValidationBanner';
import HourOverrideDialog from './roster/HourOverrideDialog';
import type { Employee, HourOverride, ValidationResult, Team, Pattern } from '../../types';

export default function MonthlyRosterPage() {
    const { teamId: paramTeamId } = useParams<{ teamId: string }>();
    const { user, userData } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const orgId = userData?.organizationId;

    // 팀 선택 (사이드바 메뉴에서 직접 접근 시)
    const [teams, setTeams] = useState<Team[]>([]);
    const [selectedTeamId, setSelectedTeamId] = useState<string>('');
    const teamId = paramTeamId || selectedTeamId;

    useEffect(() => {
        // 직접 진입(paramTeamId)에도 구독 — 공유 링크의 팀 이름 해석에 필요
        if (!orgId) return;
        const unsub = subscribeTeams(orgId, (data) => {
            setTeams(data);
            if (!paramTeamId && data.length > 0) {
                // 최초 로드 시에만 첫 팀 자동 선택 (팀 변경 시 재구독 방지)
                setSelectedTeamId(prev => prev || data[0].id);
            }
        });
        return unsub;
    }, [orgId, paramTeamId]);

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
        // 둘 다 부가 정보 — 실패해도 근무표 조회/편집에는 영향이 없으므로 화면을 깨지 않는다.
        // 단, 조용히 삼키면 원인 파악이 불가능하므로 Sentry에는 계속 보고한다.
        getActivePattern(orgId, teamId)
            .then(p => setActivePattern(p))
            .catch(err => captureError(err, { where: 'MonthlyRosterPage.getActivePattern', orgId, teamId }));
        getLastRosterDate(orgId, teamId)
            .then(date => {
                if (date) setLastRosterEndDate(date);
            })
            .catch(err => captureError(err, { where: 'MonthlyRosterPage.getLastRosterDate', orgId, teamId }));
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
    // 참조 안정화: validationResults useMemo의 의존성이므로 매 렌더 재생성 금지
    const holidayDaysArr = useMemo(() => getMonthDays(month), [getMonthDays, month]);
    const holidayDays = useMemo(() => new Set(holidayDaysArr), [holidayDaysArr]);
    const shiftCodes = useMemo(() => shiftTypes.map(st => st.code), [shiftTypes]);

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

    // 셀 더블클릭 → 시간 가감 다이얼로그 오픈
    const handleCellDoubleClick = (empIdx: number, dayIdx: number) => {
        if (!roster) return;
        const emp = roster.employees[empIdx];
        const empId = emp.employeeId;
        const existing = roster.hourOverrides?.[empId]?.[dayIdx];
        setOverrideForm(existing || {});
        setOverrideTarget({ empIdx, empId, empName: emp.employeeName, dayIdx });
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
                                if (!orgId || !teamId || !userData?.id || !roster) return;
                                if (hasChanges) {
                                    showToast('저장하지 않은 변경이 있습니다. 저장 후 공유하세요.', 'info');
                                    return;
                                }
                                try {
                                    const teamName = teams.find(t => t.id === teamId)?.name ?? '';
                                    const link = await createSharedLink({
                                        orgId, teamId, teamName, year, month,
                                        createdBy: userData.id, roster,
                                    });
                                    const url = `${window.location.origin}/shared/${link.id}`;
                                    setShareUrl(url);
                                    try { await navigator.clipboard.writeText(url); } catch { /* clipboard not available */ }
                                } catch (err) {
                                    console.error('공유 링크 생성 실패:', err);
                                    showToast('공유 링크 생성에 실패했습니다.', 'error');
                                }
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
                    <svg className="w-4 h-4 text-green-500 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" /></svg>
                    <span className="text-surface-600 dark:text-surface-300 truncate">{shareUrl}</span>
                    <span className="text-xs text-surface-400 dark:text-surface-500 whitespace-nowrap">{SHARED_LINK_VALID_DAYS}일 유효 · 이후 수정 미반영</span>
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
                <RosterTable
                    roster={roster}
                    daysInMonth={daysInMonth}
                    holidayDays={holidayDays}
                    shiftCodes={shiftCodes}
                    cellWarnings={cellWarnings}
                    empWarnings={empWarnings}
                    getDayOfWeek={getDayOfWeek}
                    onEditCell={editCell}
                    onCellDoubleClick={handleCellDoubleClick}
                />
            )}

            {/* 검증 경고 배너 (하단) */}
            {roster && validationResults.length > 0 && (
                <ValidationBanner
                    results={validationResults}
                    employees={roster.employees}
                    expanded={showWarningDetail}
                    onToggle={() => setShowWarningDetail(v => !v)}
                />
            )}

            {/* 범례 */}
            {roster && (
                <div className="flex flex-wrap gap-4 text-xs text-surface-500 dark:text-surface-400">
                    <span className="flex items-center gap-1">
                        <span className="w-4 h-4 rounded-sm bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800" />
                        공휴일/일요일
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="w-4 h-4 rounded-sm bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800" />
                        토요일
                    </span>
                    <span className="flex items-center gap-1">
                        <span className="w-4 h-4 rounded-sm bg-amber-100 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700" />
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
                        <span className="w-4 h-4 rounded-sm bg-purple-50 dark:bg-purple-900/20 border border-purple-300 dark:border-purple-700" />
                        시간 가감
                    </span>
                </div>
            )}

            {/* HourOverride 다이얼로그 */}
            {overrideTarget && (
                <HourOverrideDialog
                    empName={overrideTarget.empName}
                    dayIdx={overrideTarget.dayIdx}
                    value={overrideForm}
                    onChange={setOverrideForm}
                    onReset={() => {
                        // 기존 override 지우기
                        setHourOverride(overrideTarget.empId, overrideTarget.dayIdx, null);
                        setOverrideTarget(null);
                    }}
                    onApply={() => {
                        // roster에 hourOverrides 저장 (save 시 함께 반영)
                        setHourOverride(overrideTarget.empId, overrideTarget.dayIdx, overrideForm);
                        setOverrideTarget(null);
                    }}
                    onClose={() => setOverrideTarget(null)}
                />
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
                    // 다음 시작일 갱신 (부가 기능 — 실패해도 생성 결과에는 영향 없음)
                    try {
                        const nextDate = await getLastRosterDate(orgId!, teamId);
                        if (nextDate) setLastRosterEndDate(nextDate);
                    } catch (err) {
                        console.error('다음 시작일 갱신 실패:', err);
                    }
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
