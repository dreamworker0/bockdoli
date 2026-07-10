/**
 * common/aiPattern/PatternSummaryCard.tsx
 * AI 패턴 요약 카드 (패턴 이름 / 주기 / 주당시간 / 특징 / 주의사항)
 */
import type { AiPatternSummary } from '../../../lib/aiPattern';

interface Props {
    summary: AiPatternSummary;
    /** true: 모델 비교 화면용 축소 스타일 */
    compact?: boolean;
}

export default function PatternSummaryCard({ summary, compact = false }: Props) {
    // 주당 근무시간 배지 색상 (52h 초과 red / 40h 초과 amber / 이하 emerald)
    const hoursBadgeColor = summary.avgWeeklyHours > 52
        ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
        : summary.avgWeeklyHours > 40
            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
            : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';

    const badges = (
        <>
            <span className={`${compact ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2 py-1'} rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-medium`}>
                {summary.cycleDays}일 주기
            </span>
            <span className={`${compact ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2 py-1'} rounded-full font-medium ${hoursBadgeColor}`}>
                주 {summary.avgWeeklyHours}시간
            </span>
        </>
    );

    return (
        <div className={`bg-gradient-to-br from-primary-50 to-violet-50 dark:from-primary-900/20 dark:to-violet-900/20 rounded-xl border border-primary-200/50 dark:border-primary-700/50 ${compact ? 'p-3' : 'p-4'}`}>
            {/* 헤더 — 패턴 이름 + 주기 + 주당시간 */}
            {compact ? (
                <>
                    <div className="flex items-center justify-between mb-2">
                        <h4 className="font-bold text-surface-900 dark:text-surface-100 text-sm">
                            {summary.name}
                        </h4>
                    </div>
                    <div className="flex gap-2 mb-2">{badges}</div>
                </>
            ) : (
                <div className="flex items-center justify-between mb-3">
                    <h3 className="font-bold text-surface-900 dark:text-surface-100 text-base">
                        {summary.name}
                    </h3>
                    <div className="flex gap-2">{badges}</div>
                </div>
            )}
            {/* 특징 리스트 */}
            {summary.features.length > 0 && (
                <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
                    {summary.features.map((feat, i) => (
                        <div key={i} className={`flex items-center ${compact ? 'gap-1.5 text-xs' : 'gap-2 text-sm'} text-surface-700 dark:text-surface-300`}>
                            <svg className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} text-emerald-500 shrink-0`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                            </svg>
                            {feat}
                        </div>
                    ))}
                </div>
            )}
            {/* 주의사항 */}
            {summary.caution && (
                <div className={`flex items-start text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 rounded-lg ${compact ? 'mt-2 gap-1.5 text-[11px] p-2' : 'mt-3 gap-2 text-xs p-2.5'}`}>
                    <span className={compact ? 'shrink-0' : 'shrink-0 mt-0.5'}>⚠️</span>
                    <span>{summary.caution}</span>
                </div>
            )}
        </div>
    );
}
