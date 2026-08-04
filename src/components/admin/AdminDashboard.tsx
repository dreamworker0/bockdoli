import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useTeams from '../../hooks/useTeams';
import useDashboardStats from '../../hooks/useDashboardStats';
import { useToast } from '../../hooks/useToast';
import { WEEKLY_MAX_HOURS } from '../../lib/constants';

export default function AdminDashboard() {
    const { teams, loading: tLoading } = useTeams();
    const { stats, loading: sLoading, year, month } = useDashboardStats(teams);
    const navigate = useNavigate();
    const { showToast } = useToast();
    const loading = tLoading || sLoading;

    // 첫 가입 관리자 웰컴 메시지
    useEffect(() => {
        const flag = sessionStorage.getItem('bockdoli_admin_welcome');
        if (flag) {
            sessionStorage.removeItem('bockdoli_admin_welcome');
            showToast('🎉 기관의 첫 번째 멤버로 관리자 역할이 부여되었습니다!', 'success');
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    if (teams.length === 0) {
        return (
            <div className="space-y-6">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">대시보드</h1>
                <div className="glass-card p-12 text-center">
                    <div className="text-5xl mb-4">📊</div>
                    <p className="text-surface-500 dark:text-surface-400 mb-4">등록된 팀이 없습니다.</p>
                    <button onClick={() => navigate('/admin/teams')} className="btn-primary">팀 생성하기</button>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">
                    대시보드 — {year}년 {month}월
                </h1>
            </div>

            {/* 전체 요약 */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SummaryCard
                    icon="👥"
                    label="전체 팀"
                    value={`${teams.length}개`}
                />
                <SummaryCard
                    icon="📅"
                    label="근무표 생성"
                    value={`${stats.filter(s => s.hasRoster).length}/${teams.length}`}
                    accent={stats.some(s => !s.hasRoster) ? 'amber' : 'green'}
                />
                <SummaryCard
                    icon="⚠️"
                    label="경고"
                    value={`${stats.reduce((s, t) => s + t.warningCount, 0)}건`}
                    accent={stats.some(s => s.warningCount > 0) ? 'amber' : 'green'}
                />
                <SummaryCard
                    icon="🚨"
                    label="위반"
                    value={`${stats.reduce((s, t) => s + t.errorCount, 0)}건`}
                    accent={stats.some(s => s.errorCount > 0) ? 'red' : 'green'}
                />
            </div>

            {/* 팀별 카드 */}
            <div className="space-y-4">
                {stats.map(teamData => (
                    <div key={teamData.team.id} className="glass-card overflow-hidden">
                        {/* 팀 헤더 */}
                        <div className="px-5 py-3 bg-surface-50 dark:bg-surface-800 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <span className="text-xl">👥</span>
                                <div>
                                    <h3 className="font-semibold text-surface-900 dark:text-surface-100">{teamData.team.name}</h3>
                                    <p className="text-xs text-surface-500 dark:text-surface-400">{teamData.team.jobType}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {teamData.errorCount > 0 && (
                                    <span className="text-xs px-2 py-1 rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 font-medium">
                                        🚨 위반 {teamData.errorCount}
                                    </span>
                                )}
                                {teamData.warningCount > 0 && (
                                    <span className="text-xs px-2 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 font-medium">
                                        ⚠️ 경고 {teamData.warningCount}
                                    </span>
                                )}
                                <button
                                    onClick={() => navigate(`/admin/teams/${teamData.team.id}/roster`)}
                                    className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                                >
                                    근무표 →
                                </button>
                            </div>
                        </div>

                        {!teamData.hasRoster ? (
                            <div className="px-5 py-6 text-center text-sm text-surface-500 dark:text-surface-400">
                                {teamData.hasPattern
                                    ? '근무표가 아직 생성되지 않았습니다.'
                                    : '패턴이 등록되지 않았습니다. 먼저 패턴을 생성하세요.'}
                            </div>
                        ) : (
                            <div className="p-4 overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-surface-500 dark:text-surface-400 text-xs">
                                            <th className="text-left py-1 pr-3 font-medium">직원</th>
                                            <th className="text-right py-1 px-2 font-medium">총 근로</th>
                                            <th className="text-right py-1 px-2 font-medium">연장</th>
                                            <th className="text-right py-1 px-2 font-medium">야간</th>
                                            <th className="text-right py-1 px-2 font-medium">근무일</th>
                                            <th className="text-center py-1 pl-2 font-medium">상태</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                                        {teamData.employeeStats.map(emp => {
                                            const { settlement } = emp;
                                            const weeklyAvg = settlement.weeks.length > 0
                                                ? settlement.totalWorkHours / settlement.weeks.length
                                                : 0;
                                            const isOvertime = weeklyAvg > WEEKLY_MAX_HOURS;
                                            return (
                                                <tr key={emp.employeeId} className="hover:bg-surface-50 dark:hover:bg-surface-800/30">
                                                    <td className="py-2 pr-3 font-medium text-surface-900 dark:text-surface-100">{emp.employeeName}</td>
                                                    <td className="py-2 px-2 text-right font-mono text-surface-700 dark:text-surface-300">{settlement.totalWorkHours.toFixed(1)}h</td>
                                                    <td className={`py-2 px-2 text-right font-mono ${settlement.premiumPay.overtime > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-surface-400'}`}>
                                                        {settlement.premiumPay.overtime.toFixed(1)}h
                                                    </td>
                                                    <td className={`py-2 px-2 text-right font-mono ${settlement.totalNightHours > 0 ? 'text-purple-600 dark:text-purple-400' : 'text-surface-400'}`}>
                                                        {settlement.totalNightHours.toFixed(1)}h
                                                    </td>
                                                    <td className="py-2 px-2 text-right font-mono text-surface-700 dark:text-surface-300">{settlement.totalWorkDays}일</td>
                                                    <td className="py-2 pl-2 text-center">
                                                        {isOvertime ? (
                                                            <span className="text-xs px-1.5 py-0.5 rounded-sm bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400">초과</span>
                                                        ) : (
                                                            <span className="text-xs px-1.5 py-0.5 rounded-sm bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400">정상</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* 검증 결과 (경고/에러만 표시) */}
                        {teamData.validationResults.filter(v => v.level !== 'info').length > 0 && (
                            <div className="px-5 py-3 border-t border-surface-100 dark:border-surface-700 space-y-1">
                                {teamData.validationResults
                                    .filter(v => v.level !== 'info')
                                    .slice(0, 5)
                                    .map((v, i) => (
                                        <div key={i} className={`text-xs flex items-start gap-1.5 ${v.level === 'error' ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                            <span>{v.level === 'error' ? '🚨' : '⚠️'}</span>
                                            <span>{v.message}</span>
                                        </div>
                                    ))}
                                {teamData.validationResults.filter(v => v.level !== 'info').length > 5 && (
                                    <p className="text-xs text-surface-400">
                                        외 {teamData.validationResults.filter(v => v.level !== 'info').length - 5}건...
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

/** 요약 카드 */
function SummaryCard({ icon, label, value, accent = 'default' }: {
    icon: string;
    label: string;
    value: string;
    accent?: 'default' | 'green' | 'amber' | 'red';
}) {
    const accentColors = {
        default: 'bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300',
        green: 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300',
        amber: 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300',
        red: 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300',
    };

    return (
        <div className="glass-card p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl ${accentColors[accent]}`}>
                {icon}
            </div>
            <div>
                <p className="text-xs text-surface-500 dark:text-surface-400">{label}</p>
                <p className="text-lg font-bold text-surface-900 dark:text-surface-100">{value}</p>
            </div>
        </div>
    );
}
