/**
 * common/aiPattern/ValidationPanel.tsx
 * 패턴 검증 결과 패널 (24시간 커버리지 통과율 바 + 오류/경고 목록)
 */
import type { AiPatternValidation } from '../../../lib/aiPattern';

interface Props {
    validation: AiPatternValidation;
    /** true: 모델 비교 화면용 축소 스타일 (오류 5건/경고 3건까지만 표시) */
    compact?: boolean;
}

export default function ValidationPanel({ validation, compact = false }: Props) {
    const { passRate, errorChecks, errors, warnings, valid } = validation;

    // 통과율 색상 (100% emerald / 90% 이상 amber / 미만 red)
    const rateTextColor = passRate >= 100 ? 'text-emerald-600 dark:text-emerald-400'
        : passRate >= 90 ? 'text-amber-600 dark:text-amber-400'
            : 'text-red-600 dark:text-red-400';
    const rateBarColor = passRate >= 100 ? 'bg-emerald-500'
        : passRate >= 90 ? 'bg-amber-500'
            : 'bg-red-500';

    // 축소 모드에서는 목록 일부만 표시
    const shownErrors = compact ? errors.slice(0, 5) : errors;
    const shownWarnings = compact ? warnings.slice(0, 3) : warnings;

    return (
        <>
            {/* 통과율 바 */}
            <div className={`bg-surface-50 dark:bg-surface-800 rounded-lg ${compact ? 'p-2.5' : 'p-3'}`}>
                <div className={`flex items-center justify-between ${compact ? 'mb-1' : 'mb-1.5'}`}>
                    <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-medium text-surface-600 dark:text-surface-400`}>
                        24시간 커버리지
                    </span>
                    <span className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold ${rateTextColor}`}>
                        {passRate}%
                        {!compact && errorChecks > 0 && ` (${errorChecks}건 미충족)`}
                    </span>
                </div>
                <div className={`${compact ? 'h-1.5' : 'h-2'} bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden`}>
                    <div
                        className={`h-full rounded-full transition-all duration-500 ${rateBarColor}`}
                        style={{ width: `${passRate}%` }}
                    />
                </div>
            </div>

            {/* 검증 오류 */}
            {errors.length > 0 && (
                <div className={`bg-red-50 dark:bg-red-900/20 rounded-lg ${compact ? 'p-2.5 space-y-0.5' : 'p-3 space-y-1'}`}>
                    <h4 className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold text-red-700 dark:text-red-400`}>
                        {compact ? `⚠️ 오류 (${errors.length}건)` : '⚠️ 검증 오류'}
                    </h4>
                    {shownErrors.map((e, i) => (
                        <p key={i} className={`${compact ? 'text-[11px]' : 'text-xs'} text-red-600 dark:text-red-400`}>• {e}</p>
                    ))}
                    {compact && errors.length > 5 && (
                        <p className="text-[11px] text-red-400">...외 {errors.length - 5}건</p>
                    )}
                </div>
            )}
            {/* 주의사항/경고 */}
            {warnings.length > 0 && (
                <div className={`bg-amber-50 dark:bg-amber-900/20 rounded-lg ${compact ? 'p-2.5 space-y-0.5' : 'p-3 space-y-1'}`}>
                    <h4 className={`${compact ? 'text-[11px]' : 'text-xs'} font-bold text-amber-700 dark:text-amber-400`}>
                        {compact ? `💡 경고 (${warnings.length}건)` : '💡 주의사항'}
                    </h4>
                    {shownWarnings.map((w, i) => (
                        <p key={i} className={`${compact ? 'text-[11px]' : 'text-xs'} text-amber-600 dark:text-amber-400`}>• {w}</p>
                    ))}
                </div>
            )}
            {/* 통과 메시지 */}
            {valid && warnings.length === 0 && (
                <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-lg p-2 text-center">
                    <span className={`${compact ? 'text-[11px]' : 'text-xs'} text-emerald-700 dark:text-emerald-400 font-medium`}>
                        ✅ 근로기준법 검증 통과
                    </span>
                </div>
            )}
        </>
    );
}
