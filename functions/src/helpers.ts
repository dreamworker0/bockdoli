/**
 * helpers — Cloud Functions 공통 유틸리티
 * 구조화 로깅, 초대 코드 생성
 */
import { randomInt } from "node:crypto";

type Severity = "INFO" | "WARNING" | "ERROR";

/** 초대 코드 길이 — src/lib/constants.ts·joinOrganization·firestore.rules의 형식 regex와 일치 */
export const INVITE_CODE_LENGTH = 6;
/** 초대 코드 문자셋 — 혼동 문자(I, L, O, 0, 1) 제외 대문자·숫자 */
const INVITE_CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** 초대 코드 생성 — CSPRNG(randomInt), 10자리 (클라이언트 generateInviteCode와 동일 형식) */
export function generateInviteCode(): string {
    return Array.from(
        { length: INVITE_CODE_LENGTH },
        () => INVITE_CODE_CHARS[randomInt(INVITE_CODE_CHARS.length)]
    ).join("");
}

/**
 * 구조화 로깅 — Cloud Logging에서 severity 기반 필터링 가능
 */
export function log(
    severity: Severity,
    functionName: string,
    message: string,
    extra: Record<string, unknown> = {}
): void {
    const entry = {
        severity,
        function: functionName,
        message,
        timestamp: new Date().toISOString(),
        ...extra,
    };

    if (severity === "ERROR") {
        console.error(JSON.stringify(entry));
    } else if (severity === "WARNING") {
        console.warn(JSON.stringify(entry));
    } else {
        console.log(JSON.stringify(entry));
    }
}
