/**
 * 기관 승인 이메일 — Gmail SMTP 직접 발송 (nodemailer)
 *
 * 기존 EmailJS 발송을 대체한다. 발신 계정은 거부 이메일과 동일한 GMAIL_USER.
 * - sendApprovalMail: 서버 내부 공용 발송 함수 (AI 자동 승인 경로에서 사용)
 * - sendOrgApprovalEmail: 슈퍼관리자 수동 승인 UI가 호출하는 onCall
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import * as nodemailer from "nodemailer";
import { log } from "./helpers";
import { maskEmail } from "./mask";
import { sendApprovalAlimtalk } from "./alimtalk";

const FN = "orgApprovalEmail";
const SERVICE_URL = "https://bockdoli.web.app";

/** 초대 코드가 포함된 링크 — 클릭 시 로그인 후 자동 가입되어 바로 앱 진입 */
function serviceUrlWithCode(inviteCode: string): string {
    return `${SERVICE_URL}/?code=${encodeURIComponent(inviteCode)}`;
}

/** HTML 특수문자 이스케이프 — 사용자 입력(기관명)을 이메일 본문에 안전하게 삽입 */
function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/** 승인 이메일 HTML 본문 (스크린샷 디자인 재현) */
function buildApprovalEmailHtml(rawOrgName: string, inviteCode: string): string {
    const linkWithCode = serviceUrlWithCode(inviteCode);
    const orgName = escapeHtml(rawOrgName);
    return `
        <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #3B82F6, #2563EB); color: white; padding: 32px 24px; border-radius: 12px 12px 0 0; text-align: center;">
                <div style="font-size: 32px; margin-bottom: 8px;">📅</div>
                <h2 style="margin: 0; font-size: 22px;">기관 신청이 승인되었습니다!</h2>
                <p style="margin: 8px 0 0; font-size: 14px; opacity: 0.9;">${orgName}</p>
            </div>
            <div style="background: #FFFFFF; padding: 28px 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 12px 12px;">
                <p style="margin: 0 0 4px; color: #1E293B; font-size: 15px;">안녕하세요, <strong>${orgName}</strong> 님!</p>
                <p style="margin: 0 0 20px; color: #475569; font-size: 14px;">신청해 주셔서 감사합니다.</p>
                <p style="margin: 0 0 16px; color: #1E293B; font-size: 14px;">아래 정보를 사용하여 <strong>기관관리자</strong>로 등록해주세요.</p>

                <div style="background: #F1F5F9; border-radius: 10px; padding: 20px;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                            <td style="padding: 8px 0; color: #64748B; font-size: 13px; width: 88px; vertical-align: top;">서비스 링크</td>
                            <td style="padding: 8px 0;">
                                <a href="${linkWithCode}" style="color: #2563EB; font-weight: 600; text-decoration: none;">${SERVICE_URL}</a>
                            </td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; color: #64748B; font-size: 13px; vertical-align: top;">로그인 방법</td>
                            <td style="padding: 8px 0; color: #1E293B; font-size: 14px;">로그인 - 구글로 로그인 클릭</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; color: #64748B; font-size: 13px; vertical-align: top;">초대 코드</td>
                            <td style="padding: 8px 0;">
                                <span style="display: inline-block; background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 6px; padding: 6px 14px; font-family: monospace; font-size: 16px; letter-spacing: 2px; color: #1E293B; font-weight: 600;">${inviteCode}</span>
                            </td>
                        </tr>
                    </table>
                </div>

                <div style="margin-top: 24px; text-align: center;">
                    <a href="${linkWithCode}"
                       style="display: inline-block; background: #3B82F6; color: white; padding: 13px 32px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 15px;">
                        서비스 바로가기 →
                    </a>
                </div>

                <div style="margin-top: 24px; padding: 16px; background: #FEFCE8; border-radius: 8px; border: 1px solid #FDE68A;">
                    <p style="margin: 0 0 6px; color: #92400E; font-size: 13px; font-weight: 600;">안내사항</p>
                    <p style="margin: 0 0 4px; color: #78350F; font-size: 13px;">• 위 <strong>서비스 바로가기</strong> 버튼을 누르면 초대 코드가 자동으로 입력됩니다.</p>
                    <p style="margin: 0 0 4px; color: #78350F; font-size: 13px;">• 이 초대 코드로 처음 등록하는 Google 계정이 기관관리자로 등록됩니다.</p>
                    <p style="margin: 0; color: #78350F; font-size: 13px;">• 초대 코드는 안전하게 보관해주세요.</p>
                </div>
            </div>
            <p style="text-align: center; color: #94A3B8; font-size: 12px; margin-top: 16px;">
                이 메일은 복돌이 시스템에서 발송되었습니다.<br />
                문의사항이 있으시면 회신해주세요.
            </p>
        </div>
    `;
}

/**
 * 승인 이메일 발송 (서버 공용). 실패해도 예외를 던지지 않고 false 반환.
 */
export async function sendApprovalMail(
    recipientEmail: string,
    orgName: string,
    inviteCode: string
): Promise<boolean> {
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
        log("ERROR", FN, "GMAIL_USER/GMAIL_APP_PASSWORD 환경변수 미설정");
        return false;
    }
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
            subject: `[복돌이] 기관 신청이 승인되었습니다: ${orgName}`,
            html: buildApprovalEmailHtml(orgName, inviteCode),
        });
        log("INFO", FN, `승인 이메일 발송 성공: ${maskEmail(recipientEmail)}`);
        return true;
    } catch (err: unknown) {
        log("ERROR", FN, `승인 이메일 발송 실패: ${maskEmail(recipientEmail)}`, { error: (err as Error).message || err });
        return false;
    }
}

/**
 * 슈퍼관리자 수동 승인 UI가 호출하는 onCall.
 * 클라이언트에서 직접 Gmail SMTP를 쓸 수 없으므로 서버로 위임한다.
 */
export const sendOrgApprovalEmail = onCall(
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

        const { email, orgName, inviteCode, phone, applicantName } = request.data ?? {};
        if (typeof email !== "string" || !email.includes("@") || email.length > 254) {
            throw new HttpsError("invalid-argument", "유효한 이메일이 필요합니다.");
        }
        if (typeof orgName !== "string" || orgName.length === 0 || orgName.length > 200) {
            throw new HttpsError("invalid-argument", "기관명이 필요합니다.");
        }
        if (typeof inviteCode !== "string" || !/^[A-Z0-9]{6}$/.test(inviteCode)) {
            throw new HttpsError("invalid-argument", "유효한 초대 코드가 필요합니다.");
        }
        const safeApplicantName = typeof applicantName === "string" && applicantName.length > 0 ? applicantName : "신청자";
        const safePhone = typeof phone === "string" ? phone : "";

        // 이메일 + 알림톡 병행 발송. 채널별 실패는 무시하고, 둘 다 실패 시에만 오류.
        const emailSent = await sendApprovalMail(email, orgName, inviteCode);
        const alimtalkSent = safePhone
            ? await sendApprovalAlimtalk(safePhone, safeApplicantName, orgName, inviteCode)
            : false;

        if (!emailSent && !alimtalkSent) {
            throw new HttpsError("internal", "승인 안내 발송에 실패했습니다.");
        }
        return { success: true, emailSent, alimtalkSent };
    }
);
