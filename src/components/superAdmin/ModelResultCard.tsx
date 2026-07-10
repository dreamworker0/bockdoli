/**
 * superAdmin/ModelResultCard.tsx
 * AI 모델 비교 — 단일 모델 결과 카드
 */
import { useMemo } from 'react';
import type { ModelComparisonResult } from '../../lib/aiModelComparison';
import { validateAiPatternDetail } from '../../lib/aiPattern';
import PatternSummaryCard from '../common/aiPattern/PatternSummaryCard';
import PatternCalendarPreview from '../common/aiPattern/PatternCalendarPreview';
import GeneratedShiftTypeList from '../common/aiPattern/GeneratedShiftTypeList';
import ValidationPanel from '../common/aiPattern/ValidationPanel';

interface Props {
    data: ModelComparisonResult;
    staffNames: string[];
}

export default function ModelResultCard({ data, staffNames }: Props) {
    const { modelConfig, elapsedMs, result } = data;
    const teamSize = staffNames.length || 1;

    // 검증 상세 결과 (커버리지 통과율 + 오류/경고)
    const validation = useMemo(() => {
        if (!result.success || !result.generatedShiftTypes) return null;
        return validateAiPatternDetail(result.pattern, teamSize, result.generatedShiftTypes);
    }, [result, teamSize]);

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
                        <PatternSummaryCard summary={result.summary} compact />
                    )}

                    {/* 커버리지 바 + 검증 오류/경고 */}
                    {validation && <ValidationPanel validation={validation} compact />}

                    {/* 생성된 근무종류 */}
                    {result.generatedShiftTypes && result.generatedShiftTypes.length > 0 && (
                        <GeneratedShiftTypeList shiftTypes={result.generatedShiftTypes} compact />
                    )}

                    {/* 달력형 미리보기 */}
                    <PatternCalendarPreview
                        pattern={result.pattern}
                        teamSize={teamSize}
                        staffNames={staffNames}
                        shiftTypes={result.generatedShiftTypes}
                        compact
                    />
                </>
            )}
        </div>
    );
}
