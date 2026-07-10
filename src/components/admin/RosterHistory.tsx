import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import { getRosterHistory, revertHistoryEntry } from '../../lib/firestore';
import type { RosterHistoryEntry } from '../../lib/firestore';
import { useToast } from '../../hooks/useToast';
import { useConfirm } from '../../hooks/useConfirm';
import MonthPicker from '../common/MonthPicker';

export default function RosterHistory() {
    const { user, userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams } = useTeams();
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    const [selectedTeamId, setSelectedTeamId] = useState('');
    const teamId = selectedTeamId || teams[0]?.id;

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);

    const [entries, setEntries] = useState<RosterHistoryEntry[]>([]);
    const [loading, setLoading] = useState(false);
    const [reverting, setReverting] = useState<string | null>(null);

    const loadEntries = () => {
        if (!orgId || !teamId) return;
        setLoading(true);
        getRosterHistory(orgId, teamId, year, month)
            .then(setEntries)
            .catch(console.error)
            .finally(() => setLoading(false));
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadEntries is recreated each render
    useEffect(() => { loadEntries(); }, [orgId, teamId, year, month]);

    // 날짜별 그룹
    const grouped = useMemo(() => {
        const map = new Map<string, RosterHistoryEntry[]>();
        for (const e of entries) {
            const ts = e.createdAt?.toDate?.();
            const key = ts
                ? `${ts.getFullYear()}-${String(ts.getMonth() + 1).padStart(2, '0')}-${String(ts.getDate()).padStart(2, '0')}`
                : 'unknown';
            const arr = map.get(key) || [];
            arr.push(e);
            map.set(key, arr);
        }
        return Array.from(map.entries());
    }, [entries]);

    const handleRevert = async (entry: RosterHistoryEntry) => {
        if (!orgId || !user) return;
        if (!(await confirm({ title: '근무 되돌리기', message: `${entry.employeeName}의 ${entry.dayIndex + 1}일 근무를 '${entry.newCode}' → '${entry.previousCode}'로 되돌리시겠습니까?`, confirmColor: 'warning', confirmText: '되돌리기' }))) return;

        setReverting(entry.id);
        try {
            await revertHistoryEntry(orgId, entry, user.uid, user.displayName || '관리자');
            showToast('되돌리기 완료', 'success');
            loadEntries();
        } catch (err) {
            console.error(err);
            showToast('되돌리기 실패', 'error');
        } finally {
            setReverting(null);
        }
    };

    return (
        <div className="space-y-5">
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">수정 이력</h1>

            {/* 필터 */}
            <div className="glass-card p-4 flex flex-wrap items-end gap-4">
                {teams.length > 1 && (
                    <div>
                        <label className="block text-xs font-medium text-surface-500 mb-1">팀</label>
                        <select value={teamId} onChange={e => setSelectedTeamId(e.target.value)} className="input-field w-36 text-sm">
                            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </div>
                )}
                <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />
                <div className="text-xs text-surface-400">{entries.length}건</div>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-12"><div className="w-8 h-8 spinner" /></div>
            ) : entries.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-4xl mb-3">📝</div>
                    <p className="text-surface-500 dark:text-surface-400">이 달의 수정 이력이 없습니다.</p>
                </div>
            ) : (
                <div className="space-y-6">
                    {grouped.map(([dateKey, group]) => {
                        const [y, m, d] = dateKey.split('-').map(Number);
                        const dow = ['일', '월', '화', '수', '목', '금', '토'][new Date(y, m - 1, d).getDay()];
                        return (
                            <div key={dateKey}>
                                {/* 날짜 헤더 */}
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-8 h-8 rounded-full bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center flex-shrink-0">
                                        <span className="text-primary-600 dark:text-primary-400 text-xs font-bold">{d}</span>
                                    </div>
                                    <span className="text-sm font-semibold text-surface-700 dark:text-surface-300">
                                        {m}/{d} ({dow})
                                    </span>
                                    <span className="text-xs text-surface-400">{group.length}건</span>
                                    <div className="flex-1 border-t border-surface-200 dark:border-surface-700" />
                                </div>

                                {/* 타임라인 아이템 */}
                                <div className="ml-4 pl-4 border-l-2 border-surface-200 dark:border-surface-700 space-y-2">
                                    {group.map(e => {
                                        const ts = e.createdAt?.toDate?.();
                                        const timeStr = ts ? `${String(ts.getHours()).padStart(2, '0')}:${String(ts.getMinutes()).padStart(2, '0')}` : '';
                                        const isRevert = e.entryType === 'revert';
                                        return (
                                            <div key={e.id} className={`relative glass-card p-3 flex items-center gap-3 ${isRevert ? 'border-l-2 border-amber-400 dark:border-amber-600' : ''}`}>
                                                {/* 타임라인 도트 */}
                                                <div className={`absolute -left-[21px] w-2.5 h-2.5 rounded-full ${isRevert ? 'bg-amber-400' : 'bg-primary-400 dark:bg-primary-500'}`} />

                                                {/* 시각 */}
                                                <div className="text-xs text-surface-400 w-12 flex-shrink-0 tabular-nums">{timeStr}</div>

                                                {/* diff */}
                                                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                                    <span className="font-medium text-surface-900 dark:text-surface-100 truncate">{e.employeeName}</span>
                                                    <span className="text-xs text-surface-400">{e.dayIndex + 1}일</span>
                                                    <span className="inline-flex items-center gap-1 text-xs">
                                                        <span className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 px-1.5 py-0.5 rounded font-mono">{e.previousCode || '—'}</span>
                                                        <svg className="w-3 h-3 text-surface-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" /></svg>
                                                        <span className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 px-1.5 py-0.5 rounded font-mono">{e.newCode || '—'}</span>
                                                    </span>
                                                    {isRevert && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 font-medium">되돌리기</span>
                                                    )}
                                                    {e.reason && !isRevert && (
                                                        <span className="text-[10px] text-surface-400 truncate" title={e.reason}>💬 {e.reason}</span>
                                                    )}
                                                </div>

                                                {/* 변경자 */}
                                                <span className="text-xs text-surface-400 flex-shrink-0">{e.changedByName || '관리자'}</span>

                                                {/* 되돌리기 버튼 */}
                                                {!isRevert && (
                                                    <button
                                                        onClick={() => handleRevert(e)}
                                                        disabled={reverting === e.id}
                                                        className="text-xs text-surface-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors flex-shrink-0 p-1 rounded hover:bg-amber-50 dark:hover:bg-amber-900/20"
                                                        title="이 변경을 되돌리기"
                                                    >
                                                        {reverting === e.id ? (
                                                            <div className="w-4 h-4 spinner" />
                                                        ) : (
                                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
                                                            </svg>
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
