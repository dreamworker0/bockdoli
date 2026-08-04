/**
 * common/aiPattern/PatternCalendarPreview.tsx
 * 달력형 패턴 미리보기 (테이블 + 범례)
 */
import { useMemo } from 'react';
import type { GeneratedShiftType } from '../../../lib/aiPattern';
import { getCodeColor } from './codeColor';

// 요일 레이블
const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

interface Props {
    pattern: string[];
    teamSize: number;
    staffNames?: string[];
    shiftTypes?: GeneratedShiftType[];
    /** true: 모델 비교 화면용 축소 스타일 (일자 숫자/범례 생략) */
    compact?: boolean;
}

export default function PatternCalendarPreview({ pattern, teamSize, staffNames, shiftTypes, compact = false }: Props) {
    // 각 직원의 패턴 행
    const calendarGrid = useMemo(() => {
        const cycleDays = teamSize > 0 ? pattern.length / teamSize : 0;
        if (cycleDays <= 0) return null;

        const rows: string[][] = [];
        for (let emp = 0; emp < teamSize; emp++) {
            rows.push(pattern.slice(emp * cycleDays, (emp + 1) * cycleDays));
        }
        return { rows, cycleDays };
    }, [pattern, teamSize]);

    if (!calendarGrid) return null;

    const cellClass = compact
        ? 'inline-flex items-center justify-center w-6 h-6 rounded-sm text-[9px] font-bold'
        : 'inline-flex items-center justify-center w-7 h-7 rounded-lg text-[11px] font-bold';

    return (
        <div className={`bg-surface-50 dark:bg-surface-800 rounded-lg ${compact ? 'p-2.5' : 'p-3'}`}>
            <h4 className={`font-medium text-surface-500 dark:text-surface-400 ${compact ? 'text-[11px] mb-2' : 'text-xs mb-3'}`}>
                {compact
                    ? `📅 패턴 (${calendarGrid.cycleDays}일 주기)`
                    : `📅 패턴 미리보기 (${calendarGrid.cycleDays}일 주기)`}
            </h4>
            <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                    <thead>
                        <tr>
                            <th className={compact ? 'text-[10px] text-surface-400 font-medium p-0.5 w-8' : 'text-xs text-surface-400 font-medium p-1 w-10'}></th>
                            {Array.from({ length: calendarGrid.cycleDays }, (_, d) => (
                                <th key={d} className={`text-surface-400 font-medium p-0.5 text-center ${compact ? 'text-[9px] min-w-[24px]' : 'text-[10px] min-w-[28px]'}`}>
                                    <div>{DAY_LABELS[d % 7]}</div>
                                    {!compact && (
                                        <div className="text-surface-300 dark:text-surface-600">{d + 1}</div>
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {calendarGrid.rows.map((row, emp) => (
                            <tr key={emp}>
                                <td className={`text-surface-400 font-medium text-right whitespace-nowrap ${compact ? 'text-[10px] p-0.5' : 'text-xs p-1'}`}>
                                    {staffNames?.[emp] || (compact ? `${emp + 1}` : `${emp + 1}번`)}
                                </td>
                                {row.map((code, d) => (
                                    <td key={d} className="p-0.5 text-center">
                                        <span className={`${cellClass} ${getCodeColor(code, shiftTypes)}`}>
                                            {code || '-'}
                                        </span>
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {/* 범례 */}
            {!compact && (
                <div className="flex flex-wrap gap-2 mt-3 pt-2 border-t border-surface-200 dark:border-surface-700">
                    {shiftTypes?.map((st, i) => (
                        <div key={i} className="flex items-center gap-1">
                            <span className={`w-5 h-5 rounded-sm text-[10px] font-bold flex items-center justify-center ${getCodeColor(st.code, shiftTypes)}`}>{st.code}</span>
                            <span className="text-[10px] text-surface-500">{st.name}</span>
                        </div>
                    ))}
                    <div className="flex items-center gap-1">
                        <span className={`w-5 h-5 rounded-sm text-[10px] font-bold flex items-center justify-center ${getCodeColor('비', shiftTypes)}`}>비</span>
                        <span className="text-[10px] text-surface-500">비번</span>
                    </div>
                </div>
            )}
        </div>
    );
}
