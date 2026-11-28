/**
 * dateUtils.ts
 * 날짜 문자열 포맷 공용 유틸
 *
 * 'YYYY-MM'은 Firestore 근무표 문서 ID·공휴일 prefix 등에 쓰이는 표준 포맷이다.
 */

/** Firestore Timestamp(toDate 보유) 또는 Date·직렬화된 날짜 값 */
export type TimestampLike = { toDate: () => Date } | Date | string | number;

/** TimestampLike → Date (toDate가 있으면 호출, 없으면 new Date로 변환) */
export function toDateValue(ts: TimestampLike): Date {
    const toDate = (ts as { toDate?: () => Date }).toDate;
    return toDate ? toDate.call(ts) : new Date(ts as Date | string | number);
}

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
