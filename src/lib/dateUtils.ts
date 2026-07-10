/**
 * dateUtils.ts
 * 날짜 문자열 포맷 공용 유틸
 *
 * 'YYYY-MM'은 Firestore 근무표 문서 ID·공휴일 prefix 등에 쓰이는 표준 포맷이다.
 */

/** 연-월 → 'YYYY-MM' */
export function formatYearMonth(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, '0')}`;
}

/** 연-월-일 → 'YYYY-MM-DD' */
export function formatYMD(year: number, month: number, day: number): string {
    return `${formatYearMonth(year, month)}-${String(day).padStart(2, '0')}`;
}

/** Date → 'YYYY-MM-DD' (로컬 시간 기준) */
export function formatDateISO(date: Date): string {
    return formatYMD(date.getFullYear(), date.getMonth() + 1, date.getDate());
}
