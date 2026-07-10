import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import useTeamCardStats from '../../hooks/useTeamCardStats';
import { subscribeEmployees } from '../../lib/firestore';
import { subscribeShiftTypes } from '../../lib/firestore/shiftTypes';
import { subscribePatterns } from '../../lib/firestore/patterns';
import { analyzePatternCycle } from '../../lib/patternCycleAnalysis';
import type { Employee, ShiftType, Pattern } from '../../types';

/** 패턴 코드 → 색상 클래스 (카드 미니 블록 용) */
function getCodeBg(code: string, shiftTypes: ShiftType[]) {
    if (!code || code === '비') return 'bg-surface-300 dark:bg-surface-600';
    if (code === '휴') return 'bg-emerald-400 dark:bg-emerald-600';
    const st = shiftTypes.find(s => s.code === code);
    if (st && st.nightHours > 0) return 'bg-indigo-400 dark:bg-indigo-500';
    return 'bg-primary-400 dark:bg-primary-500';
}

/** Setup 단계 계산 */
function getSetupSteps(empCount: number, shiftCount: number, hasPattern: boolean, hasRoster: boolean) {
    return [
        { label: '직원 배정', done: empCount > 0 },
        { label: '근무종류', done: shiftCount > 0 },
        { label: '패턴 설정', done: hasPattern },
        { label: '근무표', done: hasRoster },
    ];
}

export default function TeamManager() {
    const { teams, loading, removeTeam } = useTeams();
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const navigate = useNavigate();
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [teamShiftTypes, setTeamShiftTypes] = useState<Record<string, ShiftType[]>>({});
    const [teamPatterns, setTeamPatterns] = useState<Record<string, Pattern[]>>({});

    // 팀 ID 목록 메모이제이션
    const teamIds = useMemo(() => teams.map(t => t.id), [teams]);

    // 오늘 근무 현황 훅
    const cardStats = useTeamCardStats(orgId, teamIds);

    // 직원 구독
    useEffect(() => {
        if (!orgId) return;
        return subscribeEmployees(orgId, setEmployees);
    }, [orgId]);

    // 각 팀별 근무종류 & 패턴 구독
    useEffect(() => {
        if (!orgId || teams.length === 0) return;
        const unsubs: (() => void)[] = [];
        for (const team of teams) {
            unsubs.push(
                subscribeShiftTypes(orgId, team.id, (types: ShiftType[]) => {
                    setTeamShiftTypes(prev => ({ ...prev, [team.id]: types }));
                }),
                subscribePatterns(orgId, team.id, (pats: Pattern[]) => {
                    setTeamPatterns(prev => ({ ...prev, [team.id]: pats }));
                }),
            );
        }
        return () => unsubs.forEach(u => u());
    }, [orgId, teams]);

    // 팀별 직원 수
    const getEmpCount = (teamId: string) => employees.filter(e => e.teamId === teamId).length;

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 spinner" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">
                    팀 관리
                </h1>
                <button onClick={() => navigate('/admin/teams/new/wizard')} className="btn-primary">
                    + 팀 생성
                </button>
            </div>

            {teams.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-5xl mb-4">👥</div>
                    <h3 className="text-lg font-semibold text-surface-700 dark:text-surface-300 mb-2">
                        등록된 팀이 없습니다
                    </h3>
                    <p className="text-surface-500 dark:text-surface-400 text-sm mb-6">
                        팀을 생성하고 직원을 배정한 뒤 근무 패턴을 설정하세요.
                    </p>
                    <button onClick={() => navigate('/admin/teams/new/wizard')} className="btn-primary">
                        첫 번째 팀 생성하기
                    </button>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {teams.map(team => {
                        const empCount = getEmpCount(team.id);
                        const teamEmps = employees.filter(e => e.teamId === team.id);
                        const shiftTypes = teamShiftTypes[team.id] ?? [];
                        const shiftCount = shiftTypes.length;
                        const patterns = teamPatterns[team.id] ?? [];
                        const hasPattern = patterns.length > 0;
                        const stats = cardStats[team.id];
                        const hasRoster = stats?.hasRoster ?? false;
                        const todayStats = stats?.todayStats;
                        const statsLoading = stats?.loading ?? true;

                        // 패턴 미니 블록 (최대 7일)
                        const latestPattern = patterns[0];
                        const patternPreview: string[] = [];
                        if (latestPattern && latestPattern.type === 'common') {
                            const data = latestPattern.data as string[];
                            for (let i = 0; i < Math.min(data.length, 7); i++) {
                                patternPreview.push(data[i] || '');
                            }
                        }

                        // Setup 단계
                        const setupSteps = getSetupSteps(empCount, shiftCount, hasPattern, hasRoster);
                        const completedSteps = setupSteps.filter(s => s.done).length;
                        const allDone = completedSteps === setupSteps.length;

                        // 알림 메시지 결정
                        const alerts: { icon: string; text: string; color: string }[] = [];
                        if (empCount === 0) {
                            alerts.push({ icon: '⚠️', text: '직원을 배정해주세요', color: 'text-amber-500' });
                        } else if (shiftCount === 0) {
                            alerts.push({ icon: '⚠️', text: '근무종류를 등록해주세요', color: 'text-amber-500' });
                        } else if (!hasPattern) {
                            alerts.push({ icon: '⚠️', text: '패턴을 설정해주세요', color: 'text-amber-500' });
                        } else if (!hasRoster && !statsLoading) {
                            alerts.push({ icon: '📅', text: '근무표를 생성해주세요', color: 'text-primary-500' });
                        }

                        return (
                            <div
                                key={team.id}
                                className="glass-card p-5 hover:shadow-lg transition-all cursor-pointer group relative overflow-hidden"
                                onClick={() => navigate(`/admin/teams/${team.id}`)}
                            >
                                {/* 헤더: 팀 이름 + 삭제 */}
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-primary-100 dark:bg-primary-900/40 rounded-xl flex items-center justify-center text-xl">
                                            👥
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-surface-900 dark:text-surface-100">
                                                {team.name}
                                            </h3>
                                            <p className="text-xs text-surface-500 dark:text-surface-400">
                                                {team.jobType}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            removeTeam(team.id, team.name);
                                        }}
                                        className="opacity-0 group-hover:opacity-100 transition-opacity text-red-400 hover:text-red-600 p-1"
                                        title="팀 삭제"
                                    >
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                                        </svg>
                                    </button>
                                </div>

                                {/* 요약 수치 */}
                                <div className="mt-3 flex items-center gap-3 text-xs">
                                    <span className="flex items-center gap-1 text-surface-500 dark:text-surface-400">
                                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0" />
                                        </svg>
                                        직원 {empCount}명
                                    </span>
                                    <span className="text-surface-300 dark:text-surface-600">·</span>
                                    <span className="flex items-center gap-1 text-surface-500 dark:text-surface-400">
                                        📋 근무종류 {shiftCount}개
                                    </span>
                                    {latestPattern && teamEmps.length > 0 && shiftTypes.length > 0 && (() => {
                                        const info = analyzePatternCycle(latestPattern, teamEmps, shiftTypes);
                                        return info ? (
                                            <>
                                                <span className="text-surface-300 dark:text-surface-600">·</span>
                                                <span className="text-surface-500 dark:text-surface-400">
                                                    완전주기 {info.cycleLengthDays}일
                                                </span>
                                            </>
                                        ) : null;
                                    })()}
                                </div>

                                {/* ① 오늘 근무 현황 */}
                                {todayStats && (
                                    <div className="mt-3 p-2.5 rounded-lg bg-surface-50/80 dark:bg-surface-800/60">
                                        <div className="flex items-center gap-2 text-xs font-medium text-surface-600 dark:text-surface-300 mb-2">
                                            <span className="text-emerald-500">●</span>
                                            오늘 근무 {todayStats.working}명
                                            <span className="text-surface-300 dark:text-surface-600">·</span>
                                            비번 {todayStats.off}명
                                            {todayStats.night > 0 && (
                                                <>
                                                    <span className="text-surface-300 dark:text-surface-600">·</span>
                                                    <span className="text-indigo-400">🌙 야간 {todayStats.night}명</span>
                                                </>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {todayStats.details.slice(0, 8).map((d, i) => (
                                                <span
                                                    key={i}
                                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${d.code === '비' || d.code === '휴' || !d.code
                                                        ? 'bg-surface-200 dark:bg-surface-700 text-surface-400'
                                                        : d.isNight
                                                            ? 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300'
                                                            : 'bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-300'
                                                        }`}
                                                >
                                                    <span className="opacity-70">{d.code || '-'}</span>
                                                    {d.name}
                                                </span>
                                            ))}
                                            {todayStats.details.length > 8 && (
                                                <span className="text-[10px] text-surface-400 self-center">
                                                    +{todayStats.details.length - 8}명
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* ② 패턴 컬러 블록 미리보기 */}
                                {patternPreview.length > 0 && (
                                    <div className="mt-3">
                                        <div className="text-[10px] text-surface-400 mb-1">패턴 미리보기</div>
                                        <div className="flex gap-0.5">
                                            {patternPreview.map((code, i) => (
                                                <div
                                                    key={i}
                                                    className={`flex-1 h-5 rounded-sm flex items-center justify-center text-[9px] font-bold text-white ${getCodeBg(code, shiftTypes)}`}
                                                    title={code || '비번'}
                                                >
                                                    {code || '비'}
                                                </div>
                                            ))}
                                            {(latestPattern.data as string[]).length > 7 && (
                                                <div className="flex items-center text-[9px] text-surface-400 ml-0.5">
                                                    …+{(latestPattern.data as string[]).length - 7}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* ③ 알림/경고 배지 */}
                                {alerts.length > 0 && (
                                    <div className="mt-3 space-y-1">
                                        {alerts.map((a, i) => (
                                            <div key={i} className={`flex items-center gap-1.5 text-xs ${a.color}`}>
                                                <span>{a.icon}</span>
                                                <span>{a.text}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* ④ Setup 완료도 프로그레스 */}
                                {!allDone && (
                                    <div className="mt-3">
                                        <div className="flex items-center gap-1 mb-1">
                                            {setupSteps.map((step, i) => (
                                                <div key={i} className="flex items-center gap-1">
                                                    <div
                                                        className={`w-2 h-2 rounded-full transition-colors ${step.done
                                                            ? 'bg-emerald-400'
                                                            : 'bg-surface-300 dark:bg-surface-600'
                                                            }`}
                                                        title={step.label}
                                                    />
                                                    {i < setupSteps.length - 1 && (
                                                        <div className={`w-3 h-px ${step.done
                                                            ? 'bg-emerald-400'
                                                            : 'bg-surface-300 dark:bg-surface-600'
                                                            }`} />
                                                    )}
                                                </div>
                                            ))}
                                            <span className="text-[10px] text-surface-400 ml-1">
                                                {completedSteps}/{setupSteps.length}
                                            </span>
                                        </div>
                                        <div className="text-[10px] text-surface-500 dark:text-surface-400">
                                            다음: {setupSteps.find(s => !s.done)?.label}
                                        </div>
                                    </div>
                                )}

                                {allDone && (
                                    <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-500">
                                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                                        </svg>
                                        설정 완료
                                    </div>
                                )}

                                {/* ⑤ 빠른 액션 버튼 */}
                                <div className="mt-3 pt-3 border-t border-surface-200/50 dark:border-surface-700/50 flex items-center gap-2">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); navigate(`/admin/teams/${team.id}/shift-types`); }}
                                        className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                                        title="근무종류"
                                    >
                                        📋 근무종류
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); navigate(`/admin/teams/${team.id}/patterns`); }}
                                        className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                                        title="패턴 편집"
                                    >
                                        🔄 패턴
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); navigate(`/admin/teams/${team.id}/roster`); }}
                                        className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium text-surface-500 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                                        title="근무표"
                                    >
                                        📆 근무표
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
