/**
 * common/aiPattern/codeColor.ts
 * 근무코드별 배지 색상 클래스 (AI 패턴 미리보기 공용)
 */
import type { GeneratedShiftType } from '../../../lib/aiPattern';

export function getCodeColor(code: string, shiftTypes?: GeneratedShiftType[]): string {
    if (!code || code === '비') return 'bg-surface-200 dark:bg-surface-700 text-surface-400';
    if (code === '휴') return 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';
    // 야간 계열
    const st = shiftTypes?.find(s => s.code === code);
    if (st && st.nightHours > 0) return 'bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300';
    return 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300';
}
