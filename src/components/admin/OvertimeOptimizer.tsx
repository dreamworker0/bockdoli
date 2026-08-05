import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import useShiftTypes from '../../hooks/useShiftTypes';
import useHolidays from '../../hooks/useHolidays';
import { getRoster, saveRoster } from '../../lib/firestore';
import { buildShiftMap, getCodeHours } from '../../lib/settlementCalc';
import { generateRecommendations, type Strategy, type TeamAnalysisResult } from '../../lib/overtimeOptimizer';
import type { MonthlyRoster, OrgSettings } from '../../types';
import { getOrgSettings } from '../../lib/firestore';
import MonthPicker from '../common/MonthPicker';

export default function OvertimeOptimizer() {
    const navigate = useNavigate();
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams } = useTeams();

    const [selectedTeamId, setSelectedTeamId] = useState('');
    const teamId = selectedTeamId || teams[0]?.id;

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [targetS1, setTargetS1] = useState(12);
    const [strategy, setStrategy] = useState<Strategy>('balanced');

    const { shiftTypes } = useShiftTypes(orgId, teamId);
    const { getMonthDays } = useHolidays(year);
    const holidayDays = getMonthDays(month);

    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [settings, setSettings] = useState<OrgSettings | null>(null);
    const [result, setResult] = useState<TeamAnalysisResult | null>(null);
    const [loading, setLoading] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [applying, setApplying] = useState(false);
    const [applyMessage, setApplyMessage] = useState('');

    // 근무표 + 설정 로드
    useEffect(() => {
        if (!orgId || !teamId) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
        setLoading(true);
        Promise.all([
            getRoster(orgId, teamId, year, month),
            getOrgSettings(orgId),
        ]).then(([r, s]) => {
            setRoster(r);
            setSettings(s);
        }).catch(console.error)
            .finally(() => setLoading(false));
    }, [orgId, teamId, year, month]);

    const handleAnalyze = () => {
        if (!roster || !settings) return;
        const r = generateRecommendations(roster, shiftTypes, settings, holidayDays, targetS1, strategy);
        setResult(r);
        setApplyMessage('');
    };

    // 추천 결과 → 근무표 hourOverrides 일괄 반영
    const applyToRoster = async () => {
        if (!roster || !result || !orgId || !teamId || !settings) return;
        setApplying(true);
        try {
            const shiftMap = buildShiftMap(shiftTypes);
            const updated = { ...roster, hourOverrides: { ...roster.hourOverrides } };
            let _appliedCount = 0;

            for (const rec of result.recommendations) {
                if (rec.slots.length === 0) continue;
                if (!updated.hourOverrides[rec.employeeId]) {
                    updated.hourOverrides[rec.employeeId] = {};
                }
                for (const slot of rec.slots) {
                    // 기존 근무코드에서 기본 시간을 가져옴
                    const empData = roster.employees.find(e => e.employeeId === rec.employeeId);
                    const code = empData?.days[slot.dayIdx]?.code || '';
                    const baseHours = getCodeHours(code, shiftMap, settings);
                    updated.hourOverrides[rec.employeeId][slot.dayIdx] = {
                        actualWorkHours: baseHours.workHours + slot.hours,
                        memo: `연장최적화 추천 (+${slot.hours}h)`,
                    };
                }
                _appliedCount++;
            }

            await saveRoster(orgId, teamId, updated);
            setShowConfirm(false);
            navigate(`/admin/teams/${teamId}/roster`);
        } catch (err) {
            console.error(err);
            setApplyMessage('❌ 반영 중 오류가 발생했습니다.');
        } finally {
            setApplying(false);
        }
    };

    // 반영 대상 집계
    const applyTargetCount = result?.recommendations.filter(r => r.slots.length > 0).length ?? 0;
    const applyTotalSlots = result?.recommendations.reduce((sum, r) => sum + r.slots.length, 0) ?? 0;

    return (
        <div className="space-y-5">
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">연장근로 최적화</h1>

            {/* 설정 바 */}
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
                <div>
                    <label className="block text-xs font-medium text-surface-500 mb-1">목표 S1 (시간)</label>
                    <input type="number" min={0} max={50} step={0.5} value={targetS1} onChange={e => setTargetS1(Number(e.target.value))} className="input-field w-24 text-sm h-[42px]" />
                </div>
                <div>
                    <label className="block text-xs font-medium text-surface-500 mb-1">전략</label>
                    <div className="flex gap-1">
                        {(['balanced', 'focused'] as const).map(s => (
                            <button
                                key={s}
                                onClick={() => setStrategy(s)}
                                className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${strategy === s ? 'bg-primary-600 text-white' : 'bg-surface-100 dark:bg-surface-700 text-surface-600 dark:text-surface-300'}`}
                            >
                                {s === 'balanced' ? '균등 분배' : '집중 배분'}
                            </button>
                        ))}
                    </div>
                </div>
                <button
                    onClick={handleAnalyze}
                    disabled={loading || !roster}
                    className="btn-primary text-sm"
                >
                    {loading ? '로딩...' : '분석 실행'}
                </button>
            </div>

            {/* 분석 결과 */}
            {result && (
                <div className="space-y-4">
                    {/* 요약 카드 */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <SummaryCard label="직원 수" value={result.employees.length} unit="명" />
                        <SummaryCard label="목표 S1" value={targetS1} unit="h" />
                        <SummaryCard
                            label="목표 달성"
                            value={result.recommendations.filter(r => r.achievable).length}
                            unit={`/ ${result.employees.length}`}
                        />
                        <SummaryCard
                            label="전략"
                            value={strategy === 'balanced' ? '균등' : '집중'}
                            unit=""
                        />
                    </div>

                    {/* 직원별 테이블 */}
                    <div className="glass-card overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-surface-50 dark:bg-surface-800 text-left">
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300">직원</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">현재 S1</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">목표 S1</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-right">예상 S1</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300">추천 일정</th>
                                    <th className="px-3 py-2.5 font-medium text-surface-600 dark:text-surface-300 text-center">달성</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                                {result.recommendations.map(rec => (
                                    <tr key={rec.employeeId} className="hover:bg-surface-50 dark:hover:bg-surface-800/30">
                                        <td className="px-3 py-2 font-medium text-surface-900 dark:text-surface-100">{rec.employeeName}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{rec.currentS1.toFixed(1)}h</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{rec.targetS1.toFixed(1)}h</td>
                                        <td className={`px-3 py-2 text-right font-semibold tabular-nums ${rec.achievable ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                            {rec.expectedS1.toFixed(1)}h
                                        </td>
                                        <td className="px-3 py-2">
                                            {rec.slots.length === 0 ? (
                                                <span className="text-xs text-surface-400">—</span>
                                            ) : (
                                                <div className="flex flex-wrap gap-1">
                                                    {rec.slots.map((s, i) => (
                                                        <span key={i} className="text-xs bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 px-1.5 py-0.5 rounded-sm">
                                                            {parseInt(s.date.split('-')[2])}일 +{s.hours}h
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-3 py-2 text-center">
                                            {rec.achievable ? (
                                                <span className="text-green-600 dark:text-green-400">✓</span>
                                            ) : (
                                                <span className="text-amber-600 dark:text-amber-400">△</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* 반영 버튼 */}
                    {applyTargetCount > 0 && !applyMessage && (
                        <button
                            onClick={() => setShowConfirm(true)}
                            className="btn-primary text-sm w-full"
                        >
                            📋 근무표에 일괄 반영 ({applyTargetCount}명, {applyTotalSlots}건)
                        </button>
                    )}

                    {/* 반영 완료 메시지 */}
                    {applyMessage && (
                        <div className={`glass-card p-3 text-sm font-medium ${applyMessage.startsWith('✅') ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                            {applyMessage}
                        </div>
                    )}

                    {/* 안내 */}
                    <div className="text-xs text-surface-500 dark:text-surface-400 space-y-1">
                        <p>💡 <strong>균등 분배</strong>: 여러 날에 1~3시간씩 분산 (직원 부담 최소화)</p>
                        <p>💡 <strong>집중 배분</strong>: S1 기여 효율이 높은 날에 집중 (변경 최소화)</p>
                        <p>⚠️ 주 52시간, 일 12시간 한도를 자동으로 준수합니다.</p>
                        <p>📋 반영 후에도 근무표 편집 화면에서 자유롭게 수정할 수 있습니다.</p>
                    </div>
                </div>
            )}

            {/* 확인 다이얼로그 */}
            {showConfirm && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowConfirm(false)}>
                    <div className="glass-card p-5 w-80 space-y-4" onClick={e => e.stopPropagation()}>
                        <h3 className="font-bold text-surface-900 dark:text-surface-100">근무표에 반영</h3>
                        <p className="text-sm text-surface-600 dark:text-surface-300">
                            <strong>{applyTargetCount}명</strong>의 연장근로 추천({applyTotalSlots}건)을 근무표에 반영합니다.
                        </p>
                        <p className="text-xs text-surface-400">
                            기존 시간 가감(override)이 있는 날은 덮어쓰기됩니다.  반영 후에도 근무표에서 수동 수정이 가능합니다.
                        </p>
                        <div className="flex gap-2 justify-end">
                            <button className="btn-secondary text-sm" onClick={() => setShowConfirm(false)} disabled={applying}>취소</button>
                            <button className="btn-primary text-sm" onClick={applyToRoster} disabled={applying}>
                                {applying ? '반영 중...' : '반영하기'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function SummaryCard({ label, value, unit }: { label: string; value: string | number; unit: string }) {
    return (
        <div className="glass-card p-4 text-center">
            <p className="text-xs text-surface-500 dark:text-surface-400 mb-1">{label}</p>
            <p className="text-2xl font-bold text-surface-900 dark:text-surface-100">
                {value}<span className="text-sm font-normal text-surface-400 ml-1">{unit}</span>
            </p>
        </div>
    );
}
