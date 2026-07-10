import { useState, useMemo } from 'react';
import { compareModels, MODEL_A, MODEL_B } from '../../lib/aiModelComparison';
import type { ComparisonOutput, ModelComparisonResult } from '../../lib/aiModelComparison';
import type { GeneratedShiftType } from '../../lib/aiPatternGenerator';

// ========================
// 예시 프롬프트
// ========================
const EXAMPLE_PROMPTS = [
    '주간·야간 2교대, 주말 근무 최소화',
    '야간 연속 2일 이상 금지, 야간 후 비번 1일 보장',
    '주간·야간·만근 3교대, 주말에는 최소 인원만',
];

// ========================
// 로딩 단계
// ========================
const LOADING_STEPS = [
    '직군 분석 중...',
    '근무종류 설계 중...',
    '패턴 최적화 중...',
    '근로기준법 검증 중...',
    '거의 다 됐어요!',
];

// ========================
// 모델 결과 카드
// ========================
function ModelResultCard({ data, dayLabels, staffNames }: {
    data: ModelComparisonResult;
    dayLabels: string[];
    staffNames: string[];
}) {
    const { modelConfig, elapsedMs, result, violations } = data;

    const errors = violations.filter(v => v.type === 'error');
    const warnings = violations.filter(v => v.type === 'warning');

    // 달력 미리보기
    const calendarGrid = useMemo(() => {
        if (!result.success || result.pattern.length === 0) return null;
        const teamSize = staffNames.length || 1;
        const cycleDays = result.pattern.length / teamSize;
        if (cycleDays <= 0) return null;
        const rows: string[][] = [];
        for (let emp = 0; emp < teamSize; emp++) {
            rows.push(result.pattern.slice(emp * cycleDays, (emp + 1) * cycleDays));
        }
        return { rows, cycleDays };
    }, [result, staffNames]);

    // 근무코드별 색상
    const getCodeColor = (code: string) => {
        if (!code || code === '비') return 'bg-surface-200 dark:bg-surface-700 text-surface-400';
        if (code === '휴') return 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';
        const st = result.generatedShiftTypes?.find(s => s.code === code);
        if (st && st.nightHours > 0) return 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300';
        return 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300';
    };

    // 24시간 커버리지 계산
    const coverageInfo = useMemo(() => {
        if (!result.success || !result.generatedShiftTypes) return null;
        const teamSize = staffNames.length || 1;
        const cycleDays = result.pattern.length / teamSize;
        const stMap: Record<string, GeneratedShiftType> = {};
        for (const st of result.generatedShiftTypes) stMap[st.code] = st;

        let total = 0, errorCount = 0;
        for (let d = 0; d < cycleDays; d++) {
            let dayCount = 0, nightCount = 0;
            for (let emp = 0; emp < teamSize; emp++) {
                const code = result.pattern[emp * cycleDays + d];
                const st = stMap[code];
                if (!st || code === '비' || code === '휴' || !code) continue;
                dayCount++;
                if (st.nightHours > 0) nightCount++;
            }
            total += 2;
            if (dayCount === 0) errorCount++;
            if (nightCount === 0) errorCount++;
        }
        const passRate = total > 0 ? Math.round(((total - errorCount) / total) * 100) : 100;
        return { passRate, total, errorCount };
    }, [result, staffNames]);

    return (
        <div className="flex-1 min-w-0 space-y-3">
            {/* 모델 헤더 */}
            <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-surface-900 dark:text-surface-100">
                    {modelConfig.label}
                </h3>
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${result.success
                    ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                    }`}>
                    {result.success ? '✅ 성공' : '❌ 실패'}
                </span>
            </div>

            {/* 응답 시간 */}
            <div className="flex items-center gap-4 text-xs text-surface-500 dark:text-surface-400">
                <span>⏱️ {(elapsedMs / 1000).toFixed(1)}초</span>
                <span className="text-[10px] text-surface-400 font-mono">{modelConfig.model}</span>
            </div>

            {/* 실패 시 에러 표시 */}
            {!result.success && (
                <div className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 rounded-lg p-3 text-sm">
                    {result.impossible ? (
                        <>
                            <p className="font-medium mb-1">🚫 실현 불가능</p>
                            <p className="text-xs">{result.impossibleReason}</p>
                            {result.impossibleSuggestion && (
                                <p className="text-xs mt-1">💡 {result.impossibleSuggestion}</p>
                            )}
                        </>
                    ) : (
                        result.error || 'AI 호출 실패'
                    )}
                </div>
            )}

            {/* 성공 시 결과 */}
            {result.success && (
                <>
                    {/* 요약 카드 */}
                    {result.summary && (
                        <div className="bg-gradient-to-br from-primary-50 to-violet-50 dark:from-primary-900/20 dark:to-violet-900/20 rounded-xl p-3 border border-primary-200/50 dark:border-primary-700/50">
                            <div className="flex items-center justify-between mb-2">
                                <h4 className="font-bold text-surface-900 dark:text-surface-100 text-sm">
                                    {result.summary.name}
                                </h4>
                            </div>
                            <div className="flex gap-2 mb-2">
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-medium">
                                    {result.summary.cycleDays}일 주기
                                </span>
                                <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${result.summary.avgWeeklyHours > 52
                                    ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                                    : result.summary.avgWeeklyHours > 40
                                        ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                                        : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                    }`}>
                                    주 {result.summary.avgWeeklyHours}시간
                                </span>
                            </div>
                            {result.summary.features.length > 0 && (
                                <div className="space-y-1">
                                    {result.summary.features.map((feat, i) => (
                                        <div key={i} className="flex items-center gap-1.5 text-xs text-surface-700 dark:text-surface-300">
                                            <svg className="w-3 h-3 text-emerald-500 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                                            </svg>
                                            {feat}
                                        </div>
                                    ))}
                                </div>
                            )}
                            {result.summary.caution && (
                                <div className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg p-2">
                                    <span className="shrink-0">⚠️</span>
                                    <span>{result.summary.caution}</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* 커버리지 바 */}
                    {coverageInfo && (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-2.5">
                            <div className="flex items-center justify-between mb-1">
                                <span className="text-[11px] font-medium text-surface-600 dark:text-surface-400">
                                    24시간 커버리지
                                </span>
                                <span className={`text-[11px] font-bold ${coverageInfo.passRate >= 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                                    }`}>
                                    {coverageInfo.passRate}%
                                </span>
                            </div>
                            <div className="h-1.5 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-500 ${coverageInfo.passRate >= 100 ? 'bg-emerald-500' : 'bg-red-500'
                                        }`}
                                    style={{ width: `${coverageInfo.passRate}%` }}
                                />
                            </div>
                        </div>
                    )}

                    {/* 검증 오류/경고 */}
                    {errors.length > 0 && (
                        <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-2.5 space-y-0.5">
                            <h4 className="text-[11px] font-bold text-red-700 dark:text-red-400">⚠️ 오류 ({errors.length}건)</h4>
                            {errors.slice(0, 5).map((e, i) => (
                                <p key={i} className="text-[11px] text-red-600 dark:text-red-400">• {e.message}</p>
                            ))}
                            {errors.length > 5 && (
                                <p className="text-[11px] text-red-400">...외 {errors.length - 5}건</p>
                            )}
                        </div>
                    )}
                    {warnings.length > 0 && (
                        <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-2.5 space-y-0.5">
                            <h4 className="text-[11px] font-bold text-amber-700 dark:text-amber-400">💡 경고 ({warnings.length}건)</h4>
                            {warnings.slice(0, 3).map((w, i) => (
                                <p key={i} className="text-[11px] text-amber-600 dark:text-amber-400">• {w.message}</p>
                            ))}
                        </div>
                    )}
                    {errors.length === 0 && warnings.length === 0 && (
                        <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-lg p-2 text-center">
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                                ✅ 근로기준법 검증 통과
                            </span>
                        </div>
                    )}

                    {/* 생성된 근무종류 */}
                    {result.generatedShiftTypes && result.generatedShiftTypes.length > 0 && (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-2.5">
                            <h4 className="text-[11px] font-medium text-surface-500 dark:text-surface-400 mb-1.5">
                                📋 근무종류 ({result.generatedShiftTypes.length}개)
                            </h4>
                            <div className="space-y-1">
                                {result.generatedShiftTypes.map((st, i) => (
                                    <div key={i} className="flex items-center justify-between text-xs">
                                        <div className="flex items-center gap-1.5">
                                            <span className={`inline-flex items-center justify-center w-6 h-6 rounded text-[10px] font-bold ${getCodeColor(st.code)}`}>{st.code}</span>
                                            <span className="text-surface-700 dark:text-surface-300">{st.name}</span>
                                        </div>
                                        <span className="text-[10px] text-surface-400">
                                            {st.startTime}~{st.endTime}
                                            {st.nightHours > 0 && ` (야${st.nightHours}h)`}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 달력형 미리보기 */}
                    {calendarGrid && (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-lg p-2.5">
                            <h4 className="text-[11px] font-medium text-surface-500 dark:text-surface-400 mb-2">
                                📅 패턴 ({calendarGrid.cycleDays}일 주기)
                            </h4>
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr>
                                            <th className="text-[10px] text-surface-400 font-medium p-0.5 w-8"></th>
                                            {Array.from({ length: calendarGrid.cycleDays }, (_, d) => (
                                                <th key={d} className="text-[9px] text-surface-400 font-medium p-0.5 text-center min-w-[24px]">
                                                    <div>{dayLabels[d % 7]}</div>
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {calendarGrid.rows.map((row, emp) => (
                                            <tr key={emp}>
                                                <td className="text-[10px] text-surface-400 font-medium p-0.5 text-right whitespace-nowrap">
                                                    {staffNames[emp] || `${emp + 1}`}
                                                </td>
                                                {row.map((code, d) => (
                                                    <td key={d} className="p-0.5 text-center">
                                                        <span className={`inline-flex items-center justify-center w-6 h-6 rounded text-[9px] font-bold ${getCodeColor(code)}`}>
                                                            {code || '-'}
                                                        </span>
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

// ========================
// 메인 페이지 컴포넌트
// ========================
export default function AiModelComparison() {
    const [teamSize, setTeamSize] = useState(3);
    const [jobType, setJobType] = useState('생활지원');
    const [constraints, setConstraints] = useState('');
    const [generating, setGenerating] = useState(false);
    const [loadingStep, setLoadingStep] = useState(0);
    const [comparison, setComparison] = useState<ComparisonOutput | null>(null);

    const staffNames = useMemo(
        () => Array.from({ length: teamSize }, (_, i) => `직원${i + 1}`),
        [teamSize],
    );

    const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];

    const handleCompare = async () => {
        setGenerating(true);
        setComparison(null);
        setLoadingStep(0);

        // 로딩 애니메이션
        let step = 0;
        const interval = setInterval(() => {
            step = (step + 1) % LOADING_STEPS.length;
            setLoadingStep(step);
        }, 4000);

        const result = await compareModels({
            teamSize,
            staffNames,
            jobType,
            constraints: constraints.trim() || undefined,
        });

        clearInterval(interval);
        setComparison(result);
        setGenerating(false);
    };

    // 승리 판정
    const winner = useMemo(() => {
        if (!comparison) return null;
        const a = comparison.modelA;
        const b = comparison.modelB;

        if (a.result.success && !b.result.success) return 'A';
        if (!a.result.success && b.result.success) return 'B';
        if (!a.result.success && !b.result.success) return 'draw';

        const aErrors = a.violations.filter(v => v.type === 'error').length;
        const bErrors = b.violations.filter(v => v.type === 'error').length;

        if (aErrors < bErrors) return 'A';
        if (bErrors < aErrors) return 'B';

        // 동일 오류 수 → 빠른 쪽 승리
        if (a.elapsedMs < b.elapsedMs * 0.8) return 'A';
        if (b.elapsedMs < a.elapsedMs * 0.8) return 'B';

        return 'draw';
    }, [comparison]);

    return (
        <div className="space-y-6 max-w-6xl mx-auto">
            {/* 헤더 */}
            <div>
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                    <span className="text-3xl">🧪</span> AI 모델 비교 테스트
                </h1>
                <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">
                    동일한 조건으로 두 모델을 병렬 호출하여 결과를 비교합니다
                </p>
            </div>

            {/* 모델 정보 */}
            <div className="glass-card p-4">
                <div className="grid grid-cols-2 gap-4">
                    <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3 border border-blue-200/50 dark:border-blue-700/50">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-base">🅰️</span>
                            <span className="font-semibold text-sm text-surface-900 dark:text-surface-100">{MODEL_A.label}</span>
                        </div>
                        <p className="text-[11px] text-surface-500 dark:text-surface-400 font-mono">{MODEL_A.model}</p>
                        <p className="text-[11px] text-surface-400">thinking: {MODEL_A.thinkingLevel}</p>
                    </div>
                    <div className="bg-violet-50 dark:bg-violet-900/20 rounded-lg p-3 border border-violet-200/50 dark:border-violet-700/50">
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-base">🅱️</span>
                            <span className="font-semibold text-sm text-surface-900 dark:text-surface-100">{MODEL_B.label}</span>
                        </div>
                        <p className="text-[11px] text-surface-500 dark:text-surface-400 font-mono">{MODEL_B.model}</p>
                        <p className="text-[11px] text-surface-400">thinking: {MODEL_B.thinkingLevel}</p>
                    </div>
                </div>
            </div>

            {/* 입력 */}
            <div className="glass-card p-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">직원 수</label>
                        <input
                            type="number"
                            min={2}
                            max={20}
                            value={teamSize}
                            onChange={e => setTeamSize(Math.max(2, Math.min(20, Number(e.target.value))))}
                            className="input-field"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">직군</label>
                        <select
                            value={jobType}
                            onChange={e => setJobType(e.target.value)}
                            className="input-field"
                        >
                            <option value="생활지원">생활지원</option>
                            <option value="조리">조리</option>
                            <option value="간호">간호</option>
                            <option value="사무">사무</option>
                        </select>
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                        근무 조건 (선택)
                    </label>
                    <textarea
                        value={constraints}
                        onChange={e => setConstraints(e.target.value)}
                        className="input-field h-20 resize-none"
                        placeholder="예: 주간·야간 2교대, 야간 후 비번 보장, 야간 최소화"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {EXAMPLE_PROMPTS.map((ex, i) => (
                            <button
                                key={i}
                                type="button"
                                onClick={() => setConstraints(ex)}
                                className="text-xs px-2.5 py-1 rounded-full bg-primary-50 dark:bg-primary-900/20 text-primary-600 dark:text-primary-400 hover:bg-primary-100 dark:hover:bg-primary-900/40 transition-colors"
                            >
                                {ex}
                            </button>
                        ))}
                    </div>
                </div>

                <button
                    onClick={handleCompare}
                    disabled={generating}
                    className="btn-primary w-full"
                >
                    {generating ? (
                        <span className="flex items-center justify-center gap-2">
                            <div className="w-4 h-4 spinner" />
                            {LOADING_STEPS[loadingStep] || '생성 중...'}
                        </span>
                    ) : '🚀 두 모델 동시 비교 생성'}
                </button>

                {generating && (
                    <div className="space-y-2">
                        <div className="flex gap-1">
                            {LOADING_STEPS.map((_, i) => (
                                <div
                                    key={i}
                                    className={`h-1 flex-1 rounded-full transition-all duration-500 ${i <= loadingStep ? 'bg-primary-500' : 'bg-surface-200 dark:bg-surface-700'
                                        }`}
                                />
                            ))}
                        </div>
                        <p className="text-xs text-center text-surface-400">
                            두 모델에 동일한 프롬프트를 병렬로 전송하고 있어요
                        </p>
                    </div>
                )}
            </div>

            {/* 결과 비교 */}
            {comparison && (
                <>
                    {/* 승리 배너 */}
                    {winner && winner !== 'draw' && (
                        <div className="bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-900/20 dark:to-yellow-900/20 rounded-xl p-4 border border-amber-200/50 dark:border-amber-700/50 text-center">
                            <span className="text-2xl">🏆</span>
                            <p className="font-bold text-surface-900 dark:text-surface-100 mt-1">
                                {winner === 'A' ? comparison.modelA.modelConfig.label : comparison.modelB.modelConfig.label}
                            </p>
                            <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                                {(() => {
                                    const w = winner === 'A' ? comparison.modelA : comparison.modelB;
                                    const l = winner === 'A' ? comparison.modelB : comparison.modelA;
                                    const wErr = w.violations.filter(v => v.type === 'error').length;
                                    const lErr = l.violations.filter(v => v.type === 'error').length;
                                    if (w.result.success && !l.result.success) return '상대 모델 실패';
                                    if (wErr < lErr) return `검증 오류 ${wErr}건 vs ${lErr}건`;
                                    return `응답 시간 ${(w.elapsedMs / 1000).toFixed(1)}초 vs ${(l.elapsedMs / 1000).toFixed(1)}초`;
                                })()}
                            </p>
                        </div>
                    )}
                    {winner === 'draw' && (
                        <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-4 text-center border border-surface-200 dark:border-surface-700">
                            <span className="text-2xl">🤝</span>
                            <p className="font-bold text-surface-900 dark:text-surface-100 mt-1">무승부</p>
                            <p className="text-xs text-surface-500 dark:text-surface-400">두 모델의 결과가 비슷합니다</p>
                        </div>
                    )}

                    {/* 응답 시간 비교 바 */}
                    <div className="glass-card p-4">
                        <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100 mb-3">⏱️ 응답 시간 비교</h3>
                        {(() => {
                            const maxMs = Math.max(comparison.modelA.elapsedMs, comparison.modelB.elapsedMs, 1);
                            return (
                                <div className="space-y-2">
                                    <div>
                                        <div className="flex items-center justify-between text-xs text-surface-600 dark:text-surface-400 mb-1">
                                            <span>🅰️ {MODEL_A.label}</span>
                                            <span className="font-mono">{(comparison.modelA.elapsedMs / 1000).toFixed(1)}s</span>
                                        </div>
                                        <div className="h-3 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-blue-500 rounded-full transition-all duration-700"
                                                style={{ width: `${(comparison.modelA.elapsedMs / maxMs) * 100}%` }}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <div className="flex items-center justify-between text-xs text-surface-600 dark:text-surface-400 mb-1">
                                            <span>🅱️ {MODEL_B.label}</span>
                                            <span className="font-mono">{(comparison.modelB.elapsedMs / 1000).toFixed(1)}s</span>
                                        </div>
                                        <div className="h-3 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-violet-500 rounded-full transition-all duration-700"
                                                style={{ width: `${(comparison.modelB.elapsedMs / maxMs) * 100}%` }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    {/* 좌우 비교 */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="glass-card p-4 border-t-4 border-blue-500">
                            <ModelResultCard
                                data={comparison.modelA}
                                dayLabels={dayLabels}
                                staffNames={staffNames}
                            />
                        </div>
                        <div className="glass-card p-4 border-t-4 border-violet-500">
                            <ModelResultCard
                                data={comparison.modelB}
                                dayLabels={dayLabels}
                                staffNames={staffNames}
                            />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
