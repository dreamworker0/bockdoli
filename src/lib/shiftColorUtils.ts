/**
 * shiftColorUtils.ts
 * 근무종류 코드별 색상 유틸리티
 *
 * 비번/휴가는 고정 색상, 나머지 근무코드는 팔레트에서 동적 할당.
 * 동일 코드는 항상 같은 색상을 반환한다.
 */

// ── 동적 할당용 팔레트 (충분히 구분되는 10가지 색상) ──
const BADGE_PALETTE = [
    'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
    'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
    'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
    'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
    'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
    'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300',
    'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
    'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/40 dark:text-fuchsia-300',
    'bg-lime-100 text-lime-700 dark:bg-lime-900/40 dark:text-lime-300',
];

const TEXT_PALETTE = [
    'text-teal-600 dark:text-teal-400',
    'text-rose-500 dark:text-rose-400',
    'text-indigo-500 dark:text-indigo-400',
    'text-sky-600 dark:text-sky-400',
    'text-amber-600 dark:text-amber-400',
    'text-violet-600 dark:text-violet-400',
    'text-cyan-600 dark:text-cyan-400',
    'text-orange-600 dark:text-orange-400',
    'text-fuchsia-600 dark:text-fuchsia-400',
    'text-lime-600 dark:text-lime-400',
];

/** 코드 문자의 charCode 합으로 팔레트 인덱스 결정 (결정적) */
function paletteIndex(code: string): number {
    let hash = 0;
    for (let i = 0; i < code.length; i++) {
        hash = (hash * 31 + code.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % BADGE_PALETTE.length;
}

/** 배지 스타일 — 배경 + 텍스트 색상 (범례, 캘린더 등) */
export function getShiftBadgeColor(code: string): string {
    if (code === '비') return 'bg-slate-100 text-slate-500 dark:bg-slate-800/60 dark:text-slate-400';
    if (code === '휴') return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
    return BADGE_PALETTE[paletteIndex(code)];
}

/** 텍스트 전용 색상 — 근무표 테이블 셀에서 사용 */
export function getShiftTextColor(code: string): string {
    if (code === '비') return 'text-slate-400 dark:text-slate-500';
    if (code === '휴') return 'text-emerald-600 dark:text-emerald-400';
    return TEXT_PALETTE[paletteIndex(code)];
}
