/**
 * 기관 신청 이메일 알림 — Firestore 트리거
 * organizations 컬렉션에 새 문서가 생성되면 슈퍼관리자에게 이메일 전송
 */
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import * as nodemailer from "nodemailer";

// Gmail SMTP 트랜스포터 생성
function createTransporter() {
    return nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: process.env.GMAIL_USER,
            pass: process.env.GMAIL_APP_PASSWORD,
        },
    });
}

/** HTML 특수문자 이스케이프 — 사용자 입력(기관명·신청자명)을 이메일 본문에 안전하게 삽입 */
function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/** 신청자에게 보내는 접수 확인 이메일 본문 */
function buildApplicantConfirmHtml(orgName: string, applicantName: string, appliedAt: string): string {
    return `
        <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #3B82F6, #2563EB); color: white; padding: 32px 24px; border-radius: 12px 12px 0 0; text-align: center;">
                <div style="font-size: 32px; margin-bottom: 8px;">📮</div>
                <h2 style="margin: 0; font-size: 22px;">기관 신청이 접수되었습니다</h2>
                <p style="margin: 8px 0 0; font-size: 14px; opacity: 0.9;">${orgName}</p>
            </div>
            <div style="background: #FFFFFF; padding: 28px 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 12px 12px;">
                <p style="margin: 0 0 4px; color: #1E293B; font-size: 15px;">안녕하세요, <strong>${applicantName}</strong> 님!</p>
                <p style="margin: 0 0 20px; color: #475569; font-size: 14px;">복돌이에 기관 신청을 해주셔서 감사합니다. 아래 내용으로 신청이 정상 접수되어 <strong>현재 검토 중</strong>입니다.</p>

                <div style="background: #F1F5F9; border-radius: 10px; padding: 20px;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                            <td style="padding: 8px 0; color: #64748B; font-size: 13px; width: 88px; vertical-align: top;">기관명</td>
                            <td style="padding: 8px 0; color: #1E293B; font-size: 14px; font-weight: 600;">${orgName}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; color: #64748B; font-size: 13px; vertical-align: top;">신청일시</td>
                            <td style="padding: 8px 0; color: #1E293B; font-size: 14px;">${appliedAt}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; color: #64748B; font-size: 13px; vertical-align: top;">진행 상태</td>
                            <td style="padding: 8px 0;">
                                <span style="display: inline-block; background: #FEF3C7; color: #92400E; border-radius: 999px; padding: 3px 12px; font-size: 12px; font-weight: 600;">검토 중</span>
                            </td>
                        </tr>
                    </table>
                </div>

                <div style="margin-top: 24px; padding: 16px; background: #EFF6FF; border-radius: 8px; border: 1px solid #BFDBFE;">
                    <p style="margin: 0 0 6px; color: #1E40AF; font-size: 13px; font-weight: 600;">검토 안내</p>
                    <p style="margin: 0 0 4px; color: #1E3A8A; font-size: 13px;">• 제출하신 증빙 서류를 확인해 승인 여부를 결정합니다.</p>
                    <p style="margin: 0 0 4px; color: #1E3A8A; font-size: 13px;">• 검토 결과는 <strong>이메일로 안내</strong>드립니다. 별도로 조치하실 것은 없습니다.</p>
                    <p style="margin: 0; color: #1E3A8A; font-size: 13px;">• 승인 시 이메일에 담긴 <strong>초대 코드</strong>로 처음 로그인하는 Google 계정이 기관관리자가 됩니다.</p>
                </div>
            </div>
            <p style="text-align: center; color: #94A3B8; font-size: 12px; margin-top: 16px;">
                이 메일은 복돌이 시스템에서 자동 발송되었습니다.<br />
                문의사항이 있으시면 회신해주세요.
            </p>
        </div>
    `;
}

export const notifyNewApplication = onDocumentCreated(
    "organizations/{orgId}",
    async (event) => {
        const data = event.data!.data();
        const orgId = event.params.orgId;

        // pending 상태가 아니면 무시
        if (data.status !== "pending") {
            return;
        }

        // 환경변수 확인
        if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
            console.error("GMAIL_USER 또는 GMAIL_APP_PASSWORD 환경변수가 설정되지 않았습니다.");
            return;
        }

        const orgName = data.name || "이름 없음";
        const applicantName = data.applicantName || "이름 없음";
        const orgEmail = data.applicantEmail || "이메일 없음";
        const orgPhone = data.applicantPhone || "전화번호 없음";
        const appliedAt = data.createdAt
            ? new Date(data.createdAt.seconds * 1000).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
            : new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });

        const adminEmail = process.env.ADMIN_EMAIL || "admin@example.com";

        const mailOptions = {
            from: `"기관 관리 시스템" <${process.env.GMAIL_USER}>`,
            to: adminEmail,
            subject: `[복돌이] 새 기관 신청: ${orgName}`,
            html: `
                <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #3B82F6, #2563EB); color: white; padding: 24px; border-radius: 12px 12px 0 0;">
                        <h2 style="margin: 0; font-size: 20px;">🏢 새 기관 신청이 접수되었습니다</h2>
                    </div>
                    <div style="background: #F8FAFC; padding: 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 12px 12px;">
                        <table style="width: 100%; border-collapse: collapse;">
                            <tr>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #64748B; width: 100px;">기관명</td>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; font-weight: 600; color: #1E293B;">${orgName}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #64748B;">신청자</td>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #1E293B;">${applicantName}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #64748B;">이메일</td>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #1E293B;">${orgEmail}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #64748B;">연락처</td>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #1E293B;">${orgPhone}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; color: #64748B;">신청일시</td>
                                <td style="padding: 12px 0; color: #1E293B;">${appliedAt}</td>
                            </tr>
                        </table>
                        <div style="margin-top: 20px; text-align: center;">
                            <a href="${process.env.APP_URL || 'https://your-app.web.app'}/super-admin/applications"
                               style="display: inline-block; background: #3B82F6; color: white; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: 600;">
                                신청 관리 페이지로 이동
                            </a>
                        </div>
                    </div>
                    <p style="text-align: center; color: #94A3B8; font-size: 12px; margin-top: 16px;">
                        이 메일은 기관 관리 시스템에서 자동 발송되었습니다.
                    </p>
                </div>
            `,
        };

        // 신청자 접수 확인 메일 (유효한 이메일이 있을 때만)
        const applicantEmail = typeof data.applicantEmail === "string" ? data.applicantEmail.trim() : "";
        const applicantMailOptions = applicantEmail.includes("@")
            ? {
                from: `"복돌이 시스템" <${process.env.GMAIL_USER}>`,
                to: applicantEmail,
                subject: `[복돌이] 기관 신청이 접수되었습니다: ${orgName}`,
                html: buildApplicantConfirmHtml(escapeHtml(orgName), escapeHtml(applicantName), appliedAt),
            }
            : null;

        try {
            const transporter = createTransporter();
            // 관리자 알림과 신청자 확인 메일을 함께 발송 — 한쪽 실패가 다른 쪽을 막지 않도록 allSettled
            const results = await Promise.allSettled([
                transporter.sendMail(mailOptions),
                ...(applicantMailOptions ? [transporter.sendMail(applicantMailOptions)] : []),
            ]);
            if (results[0].status === "fulfilled") {
                console.log(`신청 알림 이메일 전송 완료: org=${orgId}, name=${orgName}, to=${adminEmail}`);
            } else {
                console.error("관리자 알림 이메일 전송 실패:", (results[0].reason as any)?.message);
            }
            if (applicantMailOptions) {
                if (results[1].status === "fulfilled") {
                    console.log(`신청자 접수 확인 이메일 전송 완료: org=${orgId}, to=${applicantEmail}`);
                } else {
                    console.error("신청자 접수 확인 이메일 전송 실패:", (results[1].reason as any)?.message);
                }
            } else {
                console.warn(`신청자 이메일이 없어 접수 확인 메일을 건너뜀: org=${orgId}`);
            }
        } catch (err: any) {
            console.error("신청 알림 이메일 전송 실패:", err.message);
        }
    }
);
