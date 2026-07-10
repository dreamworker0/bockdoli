import { useState, useMemo } from 'react';
import { compareModels, MODEL_A, MODEL_B } from '../../lib/aiModelComparison';
import type { ComparisonOutput } from '../../lib/aiModelComparison';
import ModelResultCard from './ModelResultCard';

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
                            <ModelResultCard data={comparison.modelA} staffNames={staffNames} />
                        </div>
                        <div className="glass-card p-4 border-t-4 border-violet-500">
                            <ModelResultCard data={comparison.modelB} staffNames={staffNames} />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
