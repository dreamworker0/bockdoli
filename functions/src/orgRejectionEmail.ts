/**
 * 기관 반려 알림 — Gmail SMTP 이메일 + 카카오 알림톡 병행 발송
 *
 * - sendRejectionMail: 서버 내부 공용 이메일 발송 함수 (AI 자동 거절 경로에서 사용)
 * - sendOrgRejectionNotice: 슈퍼관리자 수동 거절 UI가 호출하는 onCall
 *   (이메일 + 알림톡 병행. 채널별 실패는 무시하고, 둘 다 실패 시에만 오류)
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import * as nodemailer from "nodemailer";
import { log } from "./helpers";
import { maskEmail } from "./mask";
import { sendRejectionAlimtalk } from "./alimtalk";

const FN = "orgRejectionEmail";

/** HTML 특수문자 이스케이프 — 사용자 입력(기관명·사유)을 이메일 본문에 안전하게 삽입 */
function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * 반려 이메일 발송 (Gmail SMTP). 실패해도 예외를 던지지 않고 false 반환.
 */
export async function sendRejectionMail(
    recipientEmail: string,
    rawOrgName: string,
    rawReason: string
): Promise<boolean> {
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
        log("ERROR", FN, "GMAIL_USER/GMAIL_APP_PASSWORD 환경변수 미설정");
        return false;
    }
    const orgName = escapeHtml(rawOrgName);
    const reason = escapeHtml(rawReason);
    try {
        const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
                user: process.env.GMAIL_USER,
                pass: process.env.GMAIL_APP_PASSWORD,
            },
        });

        await transporter.sendMail({
            from: `"복돌이 시스템" <${process.env.GMAIL_USER}>`,
            to: recipientEmail,
            subject: `[복돌이] 기관 신청 결과 안내: ${rawOrgName}`,
            html: `
                <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #EF4444, #DC2626); color: white; padding: 24px; border-radius: 12px 12px 0 0;">
                        <h2 style="margin: 0; font-size: 20px;">기관 신청이 승인되지 않았습니다</h2>
                    </div>
                    <div style="background: #F8FAFC; padding: 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 12px 12px;">
                        <table style="width: 100%; border-collapse: collapse;">
                            <tr>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #64748B; width: 100px;">기관명</td>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; font-weight: 600; color: #1E293B;">${orgName}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; color: #64748B;">반려 사유</td>
                                <td style="padding: 12px 0; color: #DC2626; font-weight: 600;">${reason}</td>
                            </tr>
                        </table>
                        <div style="margin-top: 20px; padding: 16px; background: #FEF2F2; border-radius: 8px; border: 1px solid #FECACA;">
                            <p style="margin: 0; color: #991B1B; font-size: 14px;">
                                내용을 확인하신 후 정보를 수정하여 다시 신청해 주시기 바랍니다.<br />
                                문의사항이 있으시면 회신해 주세요.
                            </p>
                        </div>
                    </div>
                    <p style="text-align: center; color: #94A3B8; font-size: 12px; margin-top: 16px;">
                        이 메일은 복돌이 시스템에서 발송되었습니다.
                    </p>
                </div>
            `,
        });
        log("INFO", FN, `반려 이메일 발송 성공: ${maskEmail(recipientEmail)}`);
        return true;
    } catch (err: unknown) {
        log("ERROR", FN, `반려 이메일 발송 실패: ${maskEmail(recipientEmail)}`, { error: (err as Error).message || err });
        return false;
    }
}

/**
 * 슈퍼관리자 수동 거절 UI가 호출하는 onCall — 이메일 + 알림톡 병행 발송.
 */
export const sendOrgRejectionNotice = onCall(
    {
        region: "asia-northeast3",
        timeoutSeconds: 60,
        memory: "256MiB",
    },
    async (request) => {
        // 인증 + 슈퍼관리자 확인 (Custom Claim 또는 users 문서 role)
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
        }
        if (request.auth.token.role !== "superAdmin") {
            const db = getFirestore();
            const callerDoc = await db.doc(`users/${request.auth.uid}`).get();
            if (callerDoc.data()?.role !== "superAdmin") {
                throw new HttpsError("permission-denied", "슈퍼관리자만 호출할 수 있습니다.");
            }
        }

        const { email, phone, orgName, applicantName, appliedDate, reason } = request.data ?? {};

        if (typeof orgName !== "string" || orgName.length === 0 || orgName.length > 200) {
            throw new HttpsError("invalid-argument", "기관명이 필요합니다.");
        }
        if (typeof reason !== "string" || reason.length === 0 || reason.length > 1000) {
            throw new HttpsError("invalid-argument", "반려 사유가 필요합니다.");
        }
        const safeApplicantName = typeof applicantName === "string" && applicantName.length > 0 ? applicantName : "신청자";
        const safeAppliedDate = typeof appliedDate === "string" && appliedDate.length > 0 ? appliedDate : "-";
        const hasEmail = typeof email === "string" && email.includes("@") && email.length <= 254;
        const hasPhone = typeof phone === "string" && phone.length > 0;

        let emailSent = false;
        let alimtalkSent = false;

        if (hasEmail) {
            emailSent = await sendRejectionMail(email, orgName, reason);
        }
        if (hasPhone) {
            alimtalkSent = await sendRejectionAlimtalk(phone, safeApplicantName, orgName, safeAppliedDate, reason);
        }

        if (!hasEmail && !hasPhone) {
            throw new HttpsError("invalid-argument", "이메일 또는 전화번호가 필요합니다.");
        }
        if (!emailSent && !alimtalkSent) {
            throw new HttpsError("internal", "반려 안내 발송에 실패했습니다.");
        }
        return { success: true, emailSent, alimtalkSent };
    }
);
