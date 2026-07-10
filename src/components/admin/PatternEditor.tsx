import { useState, useEffect, useMemo, Suspense } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import usePatterns from '../../hooks/usePatterns';
import useShiftTypes from '../../hooks/useShiftTypes';
import { subscribeEmployeesByTeam } from '../../lib/firestore';
import { analyzePatternCycle } from '../../lib/patternCycleAnalysis';
import { analyzePatternQuality } from '../../lib/patternQuality';
import useOrgSettings from '../../hooks/useOrgSettings';
import PatternQualityPanel from '../common/PatternQualityPanel';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import type { Employee, PatternType } from '../../types';

// AI 패턴 다이얼로그는 firebase/ai를 끌고 오므로 열 때만 로드
const AiPatternDialog = lazyWithRetry(() => import('./AiPatternDialog'));

export default function PatternEditor() {
    const { teamId } = useParams<{ teamId: string }>();
    const { userData } = useAuth();
    const navigate = useNavigate();
    const orgId = userData?.organizationId;

    const { patterns, loading: pLoading, addPattern, editPattern } = usePatterns(orgId, teamId);
    const { shiftTypes, loading: stLoading } = useShiftTypes(orgId, teamId);
    const { settings } = useOrgSettings(orgId);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [empLoading, setEmpLoading] = useState(true);

    // 편집 상태
    const [patternType, setPatternType] = useState<PatternType>('common');
    const [commonData, setCommonData] = useState<string[]>([]);
    const [individualData, setIndividualData] = useState<Record<string, string[]>>({});
    const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
    const [editingPatternId, setEditingPatternId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [showAiDialog, setShowAiDialog] = useState(false);

    // 직원 구독
    useEffect(() => {
        if (!orgId || !teamId) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loading before subscribe
        setEmpLoading(true);
        const unsub = subscribeEmployeesByTeam(orgId, teamId, (data) => {
            setEmployees(data);
            setEmpLoading(false);
        });
        return unsub;
    }, [orgId, teamId]);

    // 기존 패턴 로드
    useEffect(() => {
        if (patterns.length > 0) {
            const latest = patterns[0];
            // eslint-disable-next-line react-hooks/set-state-in-effect -- init from loaded patterns
            setPatternType(latest.type);
            setEditingPatternId(latest.id);
            setStartDate(latest.startDate || new Date().toISOString().slice(0, 10));
            if (latest.type === 'common') {
                setCommonData(latest.data as string[]);
            } else {
                setIndividualData(latest.data as Record<string, string[]>);
            }
        } else {
            // 기본 7일 패턴 초기화
            setCommonData(Array(7).fill(''));
        }
    }, [patterns]);

    const shiftCodes = ['', ...shiftTypes.map(st => st.code)];

    // 주기(LCM) 분석
    const cycleInfo = useMemo(() => {
        if (employees.length === 0 || shiftTypes.length === 0) return null;
        const currentData = patternType === 'common' ? commonData : individualData;
        // 비어있는 데이터 체크
        if (patternType === 'common') {
            if (commonData.length === 0 || commonData.every(c => !c)) return null;
        } else {
            const hasData = Object.values(individualData).some(arr => arr.some(c => c));
            if (!hasData) return null;
        }
        return analyzePatternCycle(
            { id: '', teamId: teamId || '', type: patternType, data: currentData },
            employees,
            shiftTypes,
        );
    }, [patternType, commonData, individualData, employees, shiftTypes, teamId]);

    // 패턴 품질 분석 (가산수당 예측 + 규칙 검증 + 힌트)
    const quality = useMemo(() => {
        if (employees.length === 0 || shiftTypes.length === 0 || !settings) return null;
        const currentData = patternType === 'common' ? commonData : individualData;
        if (patternType === 'common') {
            if (commonData.length === 0 || commonData.every(c => !c)) return null;
        } else {
            const hasData = Object.values(individualData).some(arr => arr.some(c => c));
            if (!hasData) return null;
        }
        return analyzePatternQuality(
            { id: '', teamId: teamId || '', type: patternType, data: currentData, startDate },
            employees,
            shiftTypes,
            settings,
        );
    }, [patternType, commonData, individualData, employees, shiftTypes, teamId, startDate, settings]);

    // 공통형: 그리드 셀 변경
    const handleCommonChange = (dayIdx: number, code: string) => {
        const next = [...commonData];
        next[dayIdx] = code;
        setCommonData(next);
    };

    // 공통형: 패턴 길이 변경
    const handleLengthChange = (len: number) => {
        const next = [...commonData];
        while (next.length < len) next.push('');
        setCommonData(next.slice(0, len));
    };

    // 개별형: 셀 변경
    const handleIndividualChange = (empId: string, dayIdx: number, code: string) => {
        const empPattern = [...(individualData[empId] || Array(7).fill(''))];
        empPattern[dayIdx] = code;
        setIndividualData(prev => ({ ...prev, [empId]: empPattern }));
    };

    // 저장
    const handleSave = async () => {
        setSaving(true);
        const data = patternType === 'common' ? commonData : individualData;
        if (editingPatternId) {
            await editPattern(editingPatternId, { type: patternType, data, startDate });
        } else {
            await addPattern(patternType, data, startDate);
        }
        setSaving(false);
    };

    const loading = pLoading || stLoading || empLoading;
    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="space-y-6">
            {/* 헤더 */}
            <div className="flex items-center gap-3">
                <button onClick={() => navigate(`/admin/teams/${teamId}/shift-types`)} className="btn-icon" aria-label="뒤로 가기">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                </button>
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">패턴 편집</h1>
                <div className="flex-1" />
                {patternType === 'common' && (
                    <button onClick={() => setShowAiDialog(true)} className="btn-secondary text-sm flex items-center gap-1">
                        ✨ AI 생성
                    </button>
                )}
                <button
                    onClick={() => navigate(`/admin/teams/${teamId}/roster`)}
                    className="btn-secondary text-sm"
                >
                    근무표 →
                </button>
                <button onClick={handleSave} disabled={saving} className="btn-primary text-sm">
                    {saving ? '저장 중...' : '저장'}
                </button>
            </div>

            {/* 설정 바 */}
            <div className="glass-card p-4 flex flex-wrap items-center gap-4">
                <div className="flex gap-2">
                    <button
                        onClick={() => setPatternType('common')}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${patternType === 'common' ? 'bg-primary-600 text-white' : 'bg-surface-100 dark:bg-surface-700 text-surface-600 dark:text-surface-300'}`}
                    >
                        공통형
                    </button>
                    <button
                        onClick={() => setPatternType('individual')}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${patternType === 'individual' ? 'bg-primary-600 text-white' : 'bg-surface-100 dark:bg-surface-700 text-surface-600 dark:text-surface-300'}`}
                    >
                        개별형
                    </button>
                </div>
                <div className="flex items-center gap-2">
                    <label className="text-sm text-surface-600 dark:text-surface-400">시작일</label>
                    <input
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        className="input-field w-40"
                    />
                </div>
                {patternType === 'common' && (
                    <div className="flex items-center gap-2">
                        <label className="text-sm text-surface-600 dark:text-surface-400">길이</label>
                        <select
                            value={commonData.length}
                            onChange={e => handleLengthChange(Number(e.target.value))}
                            className="input-field w-20"
                        >
                            {[5, 6, 7, 8, 9, 10, 12, 14].map(n => (
                                <option key={n} value={n}>{n}일</option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* 패턴 그리드 */}
            <div className="glass-card overflow-x-auto">
                {patternType === 'common' ? (
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-surface-50 dark:bg-surface-800">
                                {commonData.map((_, i) => (
                                    <th key={i} className="px-2 py-2 text-center font-medium text-surface-600 dark:text-surface-300 min-w-[60px]">
                                        {i + 1}일차
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                {commonData.map((code, i) => (
                                    <td key={i} className="px-1 py-2 text-center">
                                        <select
                                            value={code}
                                            onChange={e => handleCommonChange(i, e.target.value)}
                                            className={`w-14 text-center py-1.5 rounded-lg text-sm font-bold border transition-colors ${code ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-200 dark:border-primary-700 text-primary-700 dark:text-primary-300' : 'bg-surface-100 dark:bg-surface-700 border-surface-200 dark:border-surface-600 text-surface-400'}`}
                                        >
                                            {shiftCodes.map(c => (
                                                <option key={c} value={c}>{c || '-'}</option>
                                            ))}
                                        </select>
                                    </td>
                                ))}
                            </tr>
                        </tbody>
                    </table>
                ) : (
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-surface-50 dark:bg-surface-800">
                                <th className="px-3 py-2 text-left font-medium text-surface-600 dark:text-surface-300 sticky left-0 bg-surface-50 dark:bg-surface-800">직원</th>
                                {Array.from({ length: 7 }, (_, i) => (
                                    <th key={i} className="px-2 py-2 text-center font-medium text-surface-600 dark:text-surface-300 min-w-[60px]">
                                        {i + 1}일차
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                            {employees.map(emp => {
                                const empPattern = individualData[emp.id] || Array(7).fill('');
                                return (
                                    <tr key={emp.id} className="hover:bg-surface-50 dark:hover:bg-surface-800/50">
                                        <td className="px-3 py-2 font-medium text-surface-900 dark:text-surface-100 sticky left-0 bg-white dark:bg-surface-900">{emp.name}</td>
                                        {empPattern.slice(0, 7).map((code: string, dayIdx: number) => (
                                            <td key={dayIdx} className="px-1 py-1 text-center">
                                                <select
                                                    value={code}
                                                    onChange={e => handleIndividualChange(emp.id, dayIdx, e.target.value)}
                                                    className={`w-14 text-center py-1 rounded-lg text-xs font-bold border transition-colors ${code ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-200 dark:border-primary-700 text-primary-700 dark:text-primary-300' : 'bg-surface-100 dark:bg-surface-700 border-surface-200 dark:border-surface-600 text-surface-400'}`}
                                                >
                                                    {shiftCodes.map(c => (
                                                        <option key={c} value={c}>{c || '-'}</option>
                                                    ))}
                                                </select>
                                            </td>
                                        ))}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* 주기(LCM) 통계 카드 */}
            {cycleInfo && (
                <div className="glass-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="font-semibold text-surface-800 dark:text-surface-200">📊 주기 통계</h2>
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${cycleInfo.isUniform
                            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                            }`}>
                            {cycleInfo.isUniform ? '✅ 균질' : '⚠️ 불균질'}
                        </span>
                    </div>

                    {/* 요약 수치 */}
                    <div className="grid grid-cols-3 gap-3">
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-3 text-center">
                            <div className="text-lg font-bold text-primary-600 dark:text-primary-400">{cycleInfo.cycleLengthDays}일</div>
                            <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">완전 주기</div>
                        </div>
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-3 text-center">
                            <div className="text-lg font-bold text-amber-600 dark:text-amber-400">{cycleInfo.cycleWeeks}주</div>
                            <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">주기 환산</div>
                        </div>
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-3 text-center">
                            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                                {cycleInfo.isUniform ? `${cycleInfo.weeklyAvgHours}h` : '—'}
                            </div>
                            <div className="text-[11px] text-surface-500 dark:text-surface-400 mt-0.5">주당 평균</div>
                        </div>
                    </div>

                    {/* 직원별 상세 (펼침) */}
                    {cycleInfo.perEmployee.length > 0 && (
                        <details className="group">
                            <summary className="text-xs text-surface-500 dark:text-surface-400 cursor-pointer hover:text-primary-600 dark:hover:text-primary-400 transition-colors">
                                직원별 상세 보기 ▸
                            </summary>
                            <div className="mt-2 overflow-x-auto">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="bg-surface-50 dark:bg-surface-800">
                                            <th className="px-2 py-1.5 text-left font-medium text-surface-600 dark:text-surface-300">직원</th>
                                            {shiftTypes.map(st => (
                                                <th key={st.id} className="px-2 py-1.5 text-center font-medium text-surface-600 dark:text-surface-300">{st.code}</th>
                                            ))}
                                            <th className="px-2 py-1.5 text-center font-medium text-surface-600 dark:text-surface-300">시간</th>
                                            <th className="px-2 py-1.5 text-center font-medium text-surface-600 dark:text-surface-300">주 평균</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                                        {cycleInfo.perEmployee.map(emp => (
                                            <tr key={emp.employeeId}>
                                                <td className="px-2 py-1.5 font-medium text-surface-900 dark:text-surface-100">{emp.employeeName}</td>
                                                {shiftTypes.map(st => (
                                                    <td key={st.id} className="px-2 py-1.5 text-center text-surface-600 dark:text-surface-400">
                                                        {emp.shiftCounts[st.code] || 0}
                                                    </td>
                                                ))}
                                                <td className="px-2 py-1.5 text-center font-medium text-surface-900 dark:text-surface-100">{emp.totalHours}h</td>
                                                <td className="px-2 py-1.5 text-center font-medium text-primary-700 dark:text-primary-300">{emp.weeklyAvgHours}h</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </details>
                    )}
                </div>
            )}

            {/* 패턴 품질 패널 (가산수당 예측 + 규칙 검증 + 힌트) */}
            {quality && <PatternQualityPanel quality={quality} />}

            {/* 참고 안내 */}
            <div className="text-xs text-surface-500 dark:text-surface-400 space-y-1">
                <p>💡 <strong>공통형</strong>: 모든 직원이 동일 패턴을 순환합니다 (MOD 시프트).</p>
                <p>💡 <strong>개별형</strong>: 직원별로 다른 패턴을 지정합니다.</p>
                <p>💡 패턴 저장 후 '근무표 →' 버튼으로 월간 근무표를 자동 생성할 수 있습니다.</p>
            </div>

            {/* AI 패턴 대화상자 */}
            {showAiDialog && (
                <Suspense fallback={null}>
                    <AiPatternDialog
                        teamSize={employees.length || 5}
                        shiftTypes={shiftTypes}
                        onApply={(pattern) => {
                            setPatternType('common');
                            setCommonData(pattern);
                        }}
                        onClose={() => setShowAiDialog(false)}
                    />
                </Suspense>
            )}
        </div>
    );
}
