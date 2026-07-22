/**
 * mask — 로그 출력용 개인정보 마스킹 유틸
 * 전화번호·이름을 로그에 남길 때 일부만 노출한다.
 */

/** 전화번호 마스킹: 앞 3자리·뒤 4자리만 노출 (예: 01012345678 → 010****5678) */
export function maskPhone(phone: string | undefined | null): string {
    if (!phone) return "(없음)";
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 7) return "***";
    return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
}

/** 이름 마스킹: 가운데 글자 마스킹 (예: 홍길동 → 홍*동, 홍길 → 홍*) */
export function maskName(name: string | undefined | null): string {
    if (!name) return "(없음)";
    if (name.length <= 1) return name;
    if (name.length === 2) return `${name[0]}*`;
    return `${name[0]}${"*".repeat(name.length - 2)}${name[name.length - 1]}`;
}
