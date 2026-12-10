/**
 * sendFeedbackReply — 슈퍼관리자 의견 답변(권한·입력 검증·저장·앱 알림) + 푸시 미리보기·이메일 HTML
 *
 * 에뮬레이터에는 GMAIL_* 환경변수가 없어 이메일은 보내지 않고(emailSent=false) 건너뛴다.
 * 사용자 문서에 fcmToken이 없으므로 푸시도 실제로 나가지 않는다.
 */
import { getFirestore } from "firebase-admin/firestore";
import {
    sendFeedbackReply, buildReplyPushPreview, buildReplyEmailHtml, FEEDBACK_REPLY_TITLE,
} from "../src/sendFeedbackReply";
import { FEEDBACK_REPLY_MAX_LENGTH } from "../../shared/feedback";
import { clearEmulators, expectHttpsError } from "./helpers";

interface CallAuth {
    uid: string;
    token: Record<string, unknown>;
}

const call = (data: unknown, auth?: CallAuth) =>
    Promise.resolve(sendFeedbackReply.run({ data, auth, rawRequest: {} } as never));

const superAdminClaim: CallAuth = { uid: "sa", token: { role: "superAdmin" } };
const superAdminDoc: CallAuth = { uid: "sa2", token: { email: "x@example.com" } };
const employee: CallAuth = { uid: "empA", token: { email: "empa@example.com" } };

beforeEach(async () => {
    await clearEmulators();
    const db = getFirestore();
    await Promise.all([
        db.doc("users/sa2").set({ role: "superAdmin" }),
        db.doc("users/empA").set({ role: "employee", organizationId: "orgA" }),
        db.doc("feedbacks/f1").set({
            authorUid: "empA", userEmail: "empa@example.com", userName: "직원A",
            organizationId: "orgA", message: "**건의**", status: "unread",
        }),
        // authorUid가 없는 예전 의견
        db.doc("feedbacks/old").set({ userEmail: "old@example.com", message: "예전", status: "read" }),
    ]);
});

describe("sendFeedbackReply — 권한·입력", () => {
    it("비로그인·일반 사용자는 거부된다", async () => {
        await expectHttpsError(call({ feedbackId: "f1", replyText: "답" }), "unauthenticated");
        await expectHttpsError(call({ feedbackId: "f1", replyText: "답" }, employee), "permission-denied");
    });

    it("빈 답변·너무 긴 답변·잘못된 ID·없는 의견은 거부된다", async () => {
        await expectHttpsError(call({ feedbackId: "f1", replyText: "   " }, superAdminClaim), "invalid-argument");
        await expectHttpsError(call({ feedbackId: "f1", replyText: "가".repeat(FEEDBACK_REPLY_MAX_LENGTH + 1) }, superAdminClaim), "invalid-argument");
        await expectHttpsError(call({ feedbackId: "a/b", replyText: "답" }, superAdminClaim), "invalid-argument");
        await expectHttpsError(call({ replyText: "답" }, superAdminClaim), "invalid-argument");
        await expectHttpsError(call({ feedbackId: "none", replyText: "답" }, superAdminClaim), "not-found");
    });
});

describe("sendFeedbackReply — 저장·알림", () => {
    it("답변을 저장하고 작성자에게 원문 마크다운으로 앱 알림을 만든다", async () => {
        await expect(call({ feedbackId: "f1", replyText: "  **반영**했습니다\n- 다음 배포  " }, superAdminClaim))
            .resolves.toEqual({ success: true, notified: true, emailSent: false });

        const fb = (await getFirestore().doc("feedbacks/f1").get()).data()!;
        expect(fb).toMatchObject({ status: "resolved", reply: "**반영**했습니다\n- 다음 배포", repliedBy: "sa" });
        expect(fb.repliedAt).toBeDefined();

        const notifs = await getFirestore().collection("notifications").where("targetUid", "==", "empA").get();
        expect(notifs.size).toBe(1);
        expect(notifs.docs[0].data()).toMatchObject({
            type: "feedback_reply", title: FEEDBACK_REPLY_TITLE,
            message: "**반영**했습니다\n- 다음 배포", organizationId: "orgA", read: false,
        });
    });

    it("users 문서 role로도 슈퍼관리자를 인정한다", async () => {
        await expect(call({ feedbackId: "f1", replyText: "답" }, superAdminDoc)).resolves.toMatchObject({ success: true });
    });

    it("이미 답변한 의견에는 다시 보낼 수 없다", async () => {
        await call({ feedbackId: "f1", replyText: "첫 답" }, superAdminClaim);
        await expectHttpsError(call({ feedbackId: "f1", replyText: "둘째 답" }, superAdminClaim), "already-exists");
        const fb = (await getFirestore().doc("feedbacks/f1").get()).data()!;
        expect(fb.reply).toBe("첫 답");
    });

    it("작성자 uid가 없는 예전 의견은 답변만 저장하고 앱 알림은 만들지 않는다", async () => {
        await expect(call({ feedbackId: "old", replyText: "답" }, superAdminClaim))
            .resolves.toEqual({ success: true, notified: false, emailSent: false });
        expect((await getFirestore().doc("feedbacks/old").get()).data()).toMatchObject({ status: "resolved", reply: "답" });
        expect((await getFirestore().collection("notifications").get()).size).toBe(0);
    });
});

describe("buildReplyPushPreview — 푸시 미리보기는 평문", () => {
    it("서식 기호를 걷고 줄을 이어 붙인다", () => {
        expect(buildReplyPushPreview("# 안내\n**반영**했습니다\n- [공지](https://a.kr) 확인")).toBe("안내 반영했습니다 • 공지 확인");
    });

    it("80자를 넘으면 자르고 말줄임표를 붙인다", () => {
        const preview = buildReplyPushPreview("가".repeat(100));
        expect(preview).toBe(`${"가".repeat(80)}…`);
    });

    it("이모지를 반으로 자르지 않는다", () => {
        expect(buildReplyPushPreview(`${"가".repeat(79)}😀😀`)).toBe(`${"가".repeat(79)}😀…`);
    });
});

describe("buildReplyEmailHtml — 이메일 본문", () => {
    it("답변은 서식 HTML로, 이름·질문·답변 속 HTML은 이스케이프한다", () => {
        const html = buildReplyEmailHtml("<b>홍</b>", "<script>q</script> **질문**", "**반영** <img src=x>\n- 하나");
        expect(html).toContain("<strong>반영</strong> &lt;img src=x&gt;");
        expect(html).toContain("<ul");
        expect(html).toContain("&lt;b&gt;홍&lt;/b&gt;");
        expect(html).toContain("&lt;script&gt;q&lt;/script&gt; 질문");
        expect(html).not.toContain("<script>");
        expect(html).not.toContain("<img");
    });
});
