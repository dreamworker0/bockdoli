/**
 * 의견(feedbacks) 공용 상수 — 프론트(운영자 답변 칸)와 Functions(sendFeedbackReply)가 같은 값을 쓴다.
 */

/** 운영자 답변 최대 글자 수 — 답변 칸 maxLength와 서버 검증이 같은 값이어야 한다 */
export const FEEDBACK_REPLY_MAX_LENGTH = 5000;

/** 푸시 미리보기 글자 수 — 답변 평문을 이 길이로 자른다 */
export const FEEDBACK_REPLY_PUSH_PREVIEW_LENGTH = 80;
