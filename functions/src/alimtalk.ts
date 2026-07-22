/**
 * alimtalk — 카카오 알림톡 발송 헬퍼 (Cafe24 PHP 프록시 경유)
 *
 * Cloud Functions가 메시지를 구성하고, PHP 프록시가 알리고(aligo) API로 패스스루한다.
 * (프록시가 apikey/userid/senderkey 등 발신 인증정보를 보유 → 시크릿이 서버에 남지 않음)
 * Node.js의 \n은 LF(0x0A)이므로 CRLF 불일치 문제가 없다.
 * 차량운행일지 서비스와 동일한 프록시·카카오 채널(@소셜프리즘)을 공유한다.
 *
 * Gmail 헬퍼와 동일하게, 프록시 미설정·발송 실패 시 예외를 던지지 않고 false를 반환한다.
 *
 * 필요한 env (functions/.env):
 *   ALIMTALK_PROXY_URL   — Cafe24 PHP 프록시 엔드포인트
 *   ALIMTALK_PROXY_TOKEN — 프록시 인증 토큰(X-API-Token)
 *
 * ⚠️ message_1 본문은 aligo에 "승인 완료"된 템플릿과 공백·줄바꿈까지 정확히 일치해야
 *    발송된다(변수만 실제값으로 치환). 아래 본문은 등록 화면 스크린샷 기준 복원본이므로,
 *    실제 발송 전 등록 템플릿과 대조하여 필요하면 미세 조정할 것.
 *    (템플릿 코드: 승인 UJ_6651, 반려 UJ_6652 — 강조표기형, 버튼 없음)
 */
import { maskPhone, maskName } from "./mask";

const SERVICE_URL = "https://bockdoli.web.app";

/** 알림톡 템플릿 코드 */
export const TPL = {
    APPROVAL: "UJ_6651",
    REJECTION: "UJ_6652",
} as const;

/** 프록시로 전달하는 aligo 파라미터 (인증정보는 PHP가 추가) */
interface AligoParams {
    tpl_code: string;
    receiver_1: string;
    recvname_1: string;
    subject_1: string;
    emtitle_1: string;
    message_1: string;
    button_1?: string;
}

/**
 * 프록시로 알림톡 1건 발송. 성공 시 true, 실패·미설정 시 false (예외 없음).
 */
async function postToProxy(params: AligoParams, logLabel: string): Promise<boolean> {
    const proxyUrl = process.env.ALIMTALK_PROXY_URL;
    const proxyToken = process.env.ALIMTALK_PROXY_TOKEN;

    if (!proxyUrl || !proxyToken) {
        console.warn(`[Alimtalk] ⚠️ 프록시 환경변수 미설정 — ${logLabel} 발송 스킵`);
        return false;
    }

    try {
        const response = await fetch(proxyUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-API-Token": proxyToken,
            },
            body: JSON.stringify({ aligo_params: params }),
        });

        const result = (await response.json()) as { success?: boolean; code?: number; message?: string };

        if (result.success) {
            console.log(`[Alimtalk] ✅ ${logLabel} 발송 성공: ${maskPhone(params.receiver_1)} (${maskName(params.recvname_1)})`);
            return true;
        }
        console.error(`[Alimtalk] ❌ ${logLabel} 발송 실패: code=${result.code}, message=${result.message}`);
        return false;
    } catch (err: unknown) {
        console.error(`[Alimtalk] ❌ ${logLabel} 프록시 호출 예외:`, (err as Error).message);
        return false;
    }
}

/** 전화번호 하이픈/공백 제거. 값이 없으면 null */
function cleanPhone(phone: string | undefined | null): string | null {
    if (!phone) return null;
    const digits = phone.replace(/\D/g, "");
    return digits.length >= 9 ? digits : null;
}

/**
 * 승인 알림톡 (UJ_6651). 성공 시 true.
 * 템플릿 변수: name(신청자명), center(기관명), service_link, invite_code
 */
export async function sendApprovalAlimtalk(
    phone: string | undefined | null,
    applicantName: string,
    orgName: string,
    inviteCode: string
): Promise<boolean> {
    const receiver = cleanPhone(phone);
    if (!receiver) {
        console.warn("[Alimtalk] ⚠️ 유효한 수신 전화번호 없음 — 승인 알림톡 스킵");
        return false;
    }

    const serviceLink = `${SERVICE_URL}?code=${inviteCode}`;
    const message = [
        `안녕하세요. ${applicantName}님!`,
        `${orgName}에서 신청해주셔서 감사합니다.`,
        "",
        "아래 정보를 사용하여 기관관리자로 등록해주세요.",
        `서비스 링크 : ${serviceLink}`,
        "로그인 방법 : 구글 계정으로 로그인",
        `초대 코드 : ${inviteCode}`,
        "",
        "안내사항",
        "- 이 초대 코드로 처음 등록하는 Google 계정이 기관관리자로 등록됩니다.",
        "- 초대 코드는 안전하게 보관해주세요.",
    ].join("\n");

    return postToProxy(
        {
            tpl_code: TPL.APPROVAL,
            receiver_1: receiver,
            recvname_1: applicantName,
            subject_1: "복돌이",
            emtitle_1: "기관 신청이 승인됐습니다.",
            message_1: message,
        },
        "승인 알림톡"
    );
}

/**
 * 반려 알림톡 (UJ_6652). 성공 시 true.
 * 템플릿 변수: 이름(신청자명), 기관명, 신청일자, 반려사유. 버튼 없음.
 */
export async function sendRejectionAlimtalk(
    phone: string | undefined | null,
    applicantName: string,
    orgName: string,
    appliedDate: string,
    reason: string
): Promise<boolean> {
    const receiver = cleanPhone(phone);
    if (!receiver) {
        console.warn("[Alimtalk] ⚠️ 유효한 수신 전화번호 없음 — 반려 알림톡 스킵");
        return false;
    }

    const message = [
        `안녕하세요, ${applicantName}님.`,
        "복돌이 프로그램에 신청하신 기관 등록이 아래와 같은 사유로 반려되었습니다.",
        "내용을 확인하신 후 정보를 수정하여 다시 신청해 주시기 바랍니다.",
        `■ 신청 기관: ${orgName}`,
        `■ 신청 일자: ${appliedDate}`,
        "■ 반려 사유:",
        reason,
    ].join("\n");

    return postToProxy(
        {
            tpl_code: TPL.REJECTION,
            receiver_1: receiver,
            recvname_1: applicantName,
            subject_1: "복돌이",
            emtitle_1: "기관 신청 결과 안내",
            message_1: message,
        },
        "반려 알림톡"
    );
}
