/**
 * formatters — Firebase 의존이 없는 순수 입력 포맷 유틸
 */

/**
 * 전화번호 포맷팅 (000-0000-0000)
 */
export function formatPhoneNumber(value: string): string {
    const nums = value.replace(/[^0-9]/g, '').slice(0, 11);
    if (nums.length <= 3) return nums;
    if (nums.length <= 7) return `${nums.slice(0, 3)}-${nums.slice(3)}`;
    return `${nums.slice(0, 3)}-${nums.slice(3, 7)}-${nums.slice(7)}`;
}
