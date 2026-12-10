/**
 * sendFeedbackReply — 슈퍼관리자가 사용자 의견(feedbacks)에 답변을 보낸다 (onCall)
 *
 * 1. 답변을 의견 문서에 저장하고 상태를 'resolved'(답변 완료)로 바꾼다 — 트랜잭션으로 중복 발송을 막는다.
 * 2. 작성자 uid(authorUid)가 있으면 앱 알림(원문 마크다운) + FCM 푸시(평문 미리보기)를 보낸다.
 *    authorUid가 없는 예전 의견(2026-12 이전)은 앱 알림 대상이 없어 이메일로만 보낸다.
 * 3. 작성자 이메일로 답변을 서식 HTML로 보낸다(Gmail SMTP, 실패해도 답변 저장은 유지).
 *
 * 답변은 마크다운이다. 화면·이메일·푸시가 같은 규칙으로 해석하도록 shared/miniMarkdown.ts를 쓴다.
 * App Check는 globalOptions.ts의 전역 강제가 적용된다.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import * as nodemailer from "nodemailer";
import { log } from "./helpers";
import { maskEmail, maskUid } from "./mask";
import { sendPushToUser, createInAppNotification } from "./sendNotification";
import { renderMarkdownEmailHtml, markdownToPlainText, escapeHtml } from "./miniMarkdown";
import { FEEDBACK_REPLY_MAX_LENGTH, FEEDBACK_REPLY_PUSH_PREVIEW_LENGTH } from "../../shared/feedback";

const FN = "sendFeedbackReply";
const SERVICE_URL = "https://bockdoli.web.app";
export const FEEDBACK_REPLY_TITLE = "의견에 답변이 도착했습니다";

/** 푸시 미리보기 — 푸시는 서식을 그리지 못하므로 기호를 걷은 평문을 자른다 */
export function buildReplyPushPreview(reply: string): string {
    // 코드 포인트 단위로 센다 — UTF-16 slice는 이모지(서로게이트 쌍)를 반으로 잘라 깨진 글자를 남긴다
    const chars = Array.from(markdownToPlainText(reply).replace(/\s*\n\s*/g, " ").trim());
    return chars.length > FEEDBACK_REPLY_PUSH_PREVIEW_LENGTH
        ? `${chars.slice(0, FEEDBACK_REPLY_PUSH_PREVIEW_LENGTH).join("")}…`
        : chars.join("");
}

/** 답변 이메일 본문 — 사용자 글(이름·질문)은 모두 이스케이프, 답변은 renderMarkdownEmailHtml(이스케이프 포함) */
export function buildReplyEmailHtml(userName: string, question: string, reply: string): string {
    const plainQuestion = markdownToPlainText(question);
    const questionExcerpt = plainQuestion.length > 300 ? `${plainQuestion.slice(0, 300)}…` : plainQuestion;
    return `
<div style="font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;max-width:600px;margin:0 auto;padding:20px;">
  <div style="background:#2563EB;color:#ffffff;padding:20px 24px;border-radius:12px 12px 0 0;">
    <h2 style="margin:0;font-size:19px;">💬 보내신 의견에 답변이 도착했습니다</h2>
  </div>
  <div style="background:#F8FAFC;padding:24px;border:1px solid #E2E8F0;border-top:none;border-radius:0 0 12px 12px;">
    <p style="color:#1E293B;font-size:15px;margin:0 0 12px;">안녕하세요, <strong>${escapeHtml(userName || "사용자")}</strong>님.</p>
    <p style="color:#475569;font-size:14px;margin:0 0 16px;">복돌이에 남겨 주신 의견에 운영자가 답변했습니다.</p>
    ${questionExcerpt ? `<div style="border-left:3px solid #CBD5E1;padding:4px 12px;margin:0 0 16px;color:#64748B;font-size:13px;white-space:pre-wrap;">${escapeHtml(questionExcerpt)}</div>` : ""}
    <div style="background:#ffffff;border:1px solid #E2E8F0;border-radius:8px;padding:16px;margin:0 0 16px;">
      <p style="color:#64748B;font-size:13px;margin:0 0 8px;font-weight:bold;">운영자 답변</p>
      <div style="color:#1E293B;font-size:15px;line-height:1.6;">${renderMarkdownEmailHtml(reply)}</div>
    </div>
    <p style="color:#475569;font-size:13px;margin:0;">의견 보내 주셔서 감사합니다. <a href="${SERVICE_URL}" style="color:#2563EB;">복돌이 열기</a></p>
  </div>
  <p style="text-align:center;color:#94A3B8;font-size:12px;margin-top:16px;">이 메일은 복돌이 시스템에서 자동 발송되었습니다.</p>
</div>`;
}

async function sendReplyMail(to: string, userName: string, question: string, reply: string): Promise<boolean> {
    if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
        log("WARNING", FN, "GMAIL_USER/GMAIL_APP_PASSWORD 환경변수 미설정 — 답변 이메일 생략");
        return false;
    }
    try {
        const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
        });
        await transporter.sendMail({
            from: `"복돌이 시스템" <${process.env.GMAIL_USER}>`,
            to,
            subject: "[복돌이] 보내신 의견에 답변이 도착했습니다",
            html: buildReplyEmailHtml(userName, question, reply),
        });
        log("INFO", FN, `답변 이메일 발송: ${maskEmail(to)}`);
        return true;
    } catch (err: unknown) {
        log("ERROR", FN, `답변 이메일 발송 실패: ${maskEmail(to)}`, { error: (err as Error).message || err });
        return false;
    }
}

export const sendFeedbackReply = onCall(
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
        const db = getFirestore();
        if (request.auth.token.role !== "superAdmin") {
            const callerDoc = await db.doc(`users/${request.auth.uid}`).get();
            if (callerDoc.data()?.role !== "superAdmin") {
                throw new HttpsError("permission-denied", "슈퍼관리자만 답변할 수 있습니다.");
            }
        }

        const { feedbackId, replyText } = (request.data ?? {}) as { feedbackId?: unknown; replyText?: unknown };
        if (typeof feedbackId !== "string" || !feedbackId || feedbackId.includes("/") || feedbackId.length > 128) {
            throw new HttpsError("invalid-argument", "의견 ID가 필요합니다.");
        }
        if (typeof replyText !== "string" || !replyText.trim()) {
            throw new HttpsError("invalid-argument", "답변 내용을 입력해 주세요.");
        }
        const reply = replyText.trim();
        if (reply.length > FEEDBACK_REPLY_MAX_LENGTH) {
            throw new HttpsError("invalid-argument", `답변은 ${FEEDBACK_REPLY_MAX_LENGTH}자까지 쓸 수 있습니다.`);
        }

        // 답변 저장 — 두 운영자가 동시에 보내도 한 번만 저장·발송되게 트랜잭션으로 상태를 확인한다
        const feedbackRef = db.collection("feedbacks").doc(feedbackId);
        const feedback = await db.runTransaction(async (tx) => {
            const snap = await tx.get(feedbackRef);
            if (!snap.exists) {
                throw new HttpsError("not-found", "해당 의견을 찾을 수 없습니다.");
            }
            const data = snap.data()!;
            if (data.status === "resolved" || typeof data.reply === "string") {
                throw new HttpsError("already-exists", "이미 답변을 보낸 의견입니다.");
            }
            tx.update(feedbackRef, {
                reply,
                repliedAt: FieldValue.serverTimestamp(),
                repliedBy: request.auth!.uid,
                status: "resolved",
            });
            return data;
        });

        const authorUid = typeof feedback.authorUid === "string" ? feedback.authorUid : "";
        const userEmail = typeof feedback.userEmail === "string" ? feedback.userEmail : "";
        const userName = typeof feedback.userName === "string" ? feedback.userName : "";
        const question = typeof feedback.message === "string" ? feedback.message : "";
        const orgId = typeof feedback.organizationId === "string" ? feedback.organizationId : "";

        let notified = false;
        if (authorUid) {
            try {
                // 앱 알림에는 원문(마크다운)을 두고 알림함이 서식대로 그린다
                await createInAppNotification(authorUid, "feedback_reply", FEEDBACK_REPLY_TITLE, reply, orgId);
                notified = true;
                await sendPushToUser(authorUid, { title: FEEDBACK_REPLY_TITLE, body: buildReplyPushPreview(reply) }, { type: "feedback_reply" });
            } catch (err: unknown) {
                log("ERROR", FN, `답변 알림 실패: ${maskUid(authorUid)}`, { error: (err as Error).message || err });
            }
        } else {
            log("INFO", FN, `작성자 uid 없는 예전 의견 — 앱 알림 생략: ${feedbackId}`);
        }

        const emailSent = userEmail ? await sendReplyMail(userEmail, userName, question, reply) : false;

        log("INFO", FN, `답변 저장: ${feedbackId}`, { notified, emailSent });
        return { success: true, notified, emailSent };
    }
);
