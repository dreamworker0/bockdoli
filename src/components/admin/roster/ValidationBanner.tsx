import type { ValidationResult } from '../../../types';

interface ValidationBannerProps {
    results: ValidationResult[];
    /** 직원명 표시용 (employeeIndex → 이름) */
    employees: { employeeName: string }[];
    expanded: boolean;
    onToggle: () => void;
}

export default function ValidationBanner({ results, employees, expanded, onToggle }: ValidationBannerProps) {
    // 경고 요약 카운트
    const errorCount = results.filter(r => r.level === 'error').length;
    const warningCount = results.filter(r => r.level === 'warning').length;
    const infoCount = results.filter(r => r.level === 'info').length;

    return (
        <div
            className={`rounded-lg p-3 text-sm cursor-pointer transition-colors ${errorCount > 0
                ? 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800'
                : warningCount > 0
                    ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800'
                    : 'bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800'
                }`}
            onClick={onToggle}
        >
            <div className="flex items-center gap-3 flex-wrap">
                <span className="font-medium text-surface-900 dark:text-surface-100">
                    근무표 검증 결과
                </span>
                {errorCount > 0 && (
                    <span className="flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
                        🔴 법적 위반 {errorCount}건
                    </span>
                )}
                {warningCount > 0 && (
                    <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        🟡 권장 위반 {warningCount}건
                    </span>
                )}
                {infoCount > 0 && (
                    <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400">
                        🔵 정보 {infoCount}건
                    </span>
                )}
                <span className="text-surface-400 text-xs ml-auto">
                    {expanded ? '▲ 접기' : '▼ 상세보기'}
                </span>
            </div>
            {expanded && (
                <div className="mt-3 space-y-1 max-h-48 overflow-y-auto">
                    {results.map((r, i) => (
                        <div
                            key={i}
                            className={`flex items-start gap-2 text-xs py-0.5 ${r.level === 'error' ? 'text-red-700 dark:text-red-300' :
                                r.level === 'warning' ? 'text-amber-700 dark:text-amber-300' :
                                    'text-blue-700 dark:text-blue-300'
                                }`}
                        >
                            <span className="flex-shrink-0">
                                {r.level === 'error' ? '⚠️' : r.level === 'warning' ? '⚡' : '💡'}
                            </span>
                            <span>
                                {r.employeeIndex != null && employees[r.employeeIndex] && (
                                    <strong>{employees[r.employeeIndex].employeeName}: </strong>
                                )}
                                {r.message}
                            </span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
