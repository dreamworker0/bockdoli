/**
 * common/aiPattern/GeneratedShiftTypeList.tsx
 * AI가 생성한 근무종류 목록
 */
import type { GeneratedShiftType } from '../../../lib/aiPattern';
import { getCodeColor } from './codeColor';

interface Props {
    shiftTypes: GeneratedShiftType[];
    /** true: 모델 비교 화면용 축소 스타일 */
    compact?: boolean;
}

export default function GeneratedShiftTypeList({ shiftTypes, compact = false }: Props) {
    if (shiftTypes.length === 0) return null;

    return (
        <div className={`bg-surface-50 dark:bg-surface-800 rounded-lg ${compact ? 'p-2.5' : 'p-3'}`}>
            <h4 className={`font-medium text-surface-500 dark:text-surface-400 ${compact ? 'text-[11px] mb-1.5' : 'text-xs mb-2'}`}>
                {compact
                    ? `📋 근무종류 (${shiftTypes.length}개)`
                    : `📋 생성된 근무종류 (${shiftTypes.length}개)`}
            </h4>
            <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
                {shiftTypes.map((st, i) => (
                    <div key={i} className={`flex items-center justify-between ${compact ? 'text-xs' : 'text-sm'}`}>
                        <div className={`flex items-center ${compact ? 'gap-1.5' : 'gap-2'}`}>
                            <span className={`inline-flex items-center justify-center ${compact ? 'w-6 h-6 rounded-sm text-[10px]' : 'w-7 h-7 rounded-lg text-xs'} font-bold ${getCodeColor(st.code, shiftTypes)}`}>{st.code}</span>
                            <span className="text-surface-700 dark:text-surface-300">{st.name}</span>
                        </div>
                        <span className={`${compact ? 'text-[10px]' : 'text-xs'} text-surface-400`}>
                            {st.startTime}~{st.endTime}
                            {st.nightHours > 0 && (compact ? ` (야${st.nightHours}h)` : ` (야간 ${st.nightHours}h)`)}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
}
