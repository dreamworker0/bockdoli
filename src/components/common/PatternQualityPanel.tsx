/**
 * PatternQualityPanel — 패턴 품질 분석 결과 표시 패널
 *
 * analyzePatternQuality() 결과를 받아 점수·뱃지·직원별 예상 가산수당·
 * 최적화 힌트를 보여준다. PatternEditor / AiPatternDialog 등에서 공용.
 */
import type { PatternQualityResult } from '../../lib/patternQuality';

interface Props {
    quality: PatternQualityResult;
    /** 근무종류 코드 목록 (표 헤더용, 선택) */
    compact?: boolean;
}

function scoreColor(score: number): string {
    if (score >= 90) return 'text-emerald-600 dark:text-emerald-400';
    if (score >= 70) return 'text-amber-600 dark:text-amber-400';
    return 'text-red-600 dark:text-red-400';
}

const BADGE_STYLE: Record<string, string> = {
    '법정 준수': 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300',
    '수당 여유': 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300',
    '야간 균등': 'bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300',
    '주말 공평': 'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300',
};

export default function PatternQualityPanel({ quality, compact = false }: Props) {
    const allHints = quality.perEmployee.flatMap(e =>
        e.hints.map(h => ({ name: e.employeeName, text: h })),
    );

    return (
        <div className={compact ? 'space-y-3' : 'glass-card p-5 space-y-4'}>
            {/* 점수 + 뱃지 */}
            <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-baseline gap-2">
                    <h2 className="font-semibold text-surface-800 dark:text-surface-200">🧮 패턴 품질</h2>
                    <span className={`text-2xl font-bold ${scoreColor(quality.score)}`}>{quality.score}</span>
                    <span className="text-xs text-surface-400">/ 100</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {quality.badges.length === 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-surface-100 dark:bg-surface-700 text-surface-500">
                            개선 여지 있음
                        </span>
                    )}
                    {quality.badges.map(b => (
                        <span key={b} className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${BADGE_STYLE[b] || 'bg-surface-100 text-surface-600'}`}>
                            {b}
                        </span>
                    ))}
                </div>
            </div>

            {/* 위반 요약 */}
            {(quality.errorCount > 0 || quality.warningCount > 0) && (
                <div className="flex gap-3 text-xs">
                    {quality.errorCount > 0 && (
                        <span className="text-red-600 dark:text-red-400 font-medium">🔴 법적 위반 {quality.errorCount}건</span>
                    )}
                    {quality.warningCount > 0 && (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">🟡 권장 위반 {quality.warningCount}건</span>
                    )}
                </div>
            )}

            {/* 직원별 예상 가산수당 시수 */}
            <div className="overflow-x-auto">
                <table className="w-full text-xs">
                    <thead>
                        <tr className="bg-surface-50 dark:bg-surface-800">
                            <th className="px-2 py-1.5 text-left font-medium text-surface-600 dark:text-surface-300">직원</th>
                            <th className="px-2 py-1.5 text-center font-medium text-surface-600 dark:text-surface-300">주 평균</th>
                            <th className="px-2 py-1.5 text-center font-medium text-surface-600 dark:text-surface-300">연장(S1)</th>
                            <th className="px-2 py-1.5 text-center font-medium text-surface-600 dark:text-surface-300">휴일(S2)</th>
                            <th className="px-2 py-1.5 text-center font-medium text-surface-600 dark:text-surface-300">합계(S3)</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                        {quality.perEmployee.map(e => (
                            <tr key={e.employeeId}>
                                <td className="px-2 py-1.5 font-medium text-surface-900 dark:text-surface-100">{e.employeeName}</td>
                                <td className="px-2 py-1.5 text-center text-surface-600 dark:text-surface-400">{e.weeklyAvgHours}h</td>
                                <td className={`px-2 py-1.5 text-center font-medium ${e.monthlyS1 > 40 ? 'text-red-600 dark:text-red-400' : 'text-surface-900 dark:text-surface-100'}`}>{e.monthlyS1}h</td>
                                <td className="px-2 py-1.5 text-center text-surface-600 dark:text-surface-400">{e.monthlyS2}h</td>
                                <td className="px-2 py-1.5 text-center font-medium text-primary-700 dark:text-primary-300">{e.monthlyS3}h</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <p className="text-[11px] text-surface-400 mt-1">※ 월 환산 예측치 (공휴일 미반영). 실제 값은 월별 근무표에서 확정됩니다.</p>
            </div>

            {/* 최적화 힌트 */}
            {allHints.length > 0 && (
                <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-surface-600 dark:text-surface-300">💡 조정 힌트</h3>
                    <ul className="space-y-1">
                        {allHints.map((h, i) => (
                            <li key={i} className="text-[11px] text-surface-600 dark:text-surface-400 flex gap-1.5">
                                <span className="font-medium text-surface-700 dark:text-surface-300 shrink-0">{h.name}:</span>
                                <span>{h.text}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
