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

/**
 * 휴대폰 번호 여부 (010·011·016·017·018·019, 하이픈·공백 무시)
 * 승인·반려 결과를 카카오 알림톡으로 보내므로 유선 번호(02-, 031- 등)는 받지 않는다.
 * 서버 functions/src/submitOrgApplication.ts의 MOBILE_RE와 같은 규칙이다.
 */
export function isMobilePhone(value: string): boolean {
    // 010은 항상 11자리, 011·016~019(구 번호)는 10~11자리
    return /^(010\d{8}|01[16789]\d{7,8})$/.test(value.replace(/[\s-]/g, ''));
}
