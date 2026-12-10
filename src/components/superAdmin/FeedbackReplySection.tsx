import { useState } from 'react';
import type { Feedback } from '../../types';
import MarkdownText from '../common/MarkdownText';
import MarkdownEditor from '../common/MarkdownEditor';
import { toDateValue } from '../../lib/dateUtils';
import { FEEDBACK_REPLY_MAX_LENGTH } from '../../../shared/feedback';

/**
 * 의견 답변 영역 — 운영자 '의견 관리'에서 의견을 펼쳤을 때 아래에 붙는다.
 * - 답변 전: 서식 단추 줄 + 쓰기/미리보기 편집기, [답변 보내기]
 * - 답변 후: 보낸 답변을 사용자에게 보이는 모습(MarkdownText) 그대로 보여 준다
 *
 * 답변은 사용자 알림함·이메일에서 같은 규칙(shared/miniMarkdown.ts)으로 그려진다.
 */
interface FeedbackReplySectionProps {
    feedback: Feedback;
    sending: boolean;
    onSend: (feedbackId: string, replyText: string) => Promise<boolean>;
}

/** 마우스·트랙패드가 있는 기기인가 — 터치 기기에서는 의견을 펼치기만 해도 키보드가 뜨지 않게 자동 포커스를 끈다 */
function hasFinePointer(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        && window.matchMedia('(pointer: fine)').matches;
}

function formatRepliedAt(feedback: Feedback): string {
    if (!feedback.repliedAt) return '';
    return toDateValue(feedback.repliedAt).toLocaleDateString('ko-KR', {
        year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
}

export default function FeedbackReplySection({ feedback, sending, onSend }: FeedbackReplySectionProps) {
    const [replyText, setReplyText] = useState('');
    const editorId = `reply-${feedback.id}`;
    const helpId = `reply-help-${feedback.id}`;

    if (feedback.status === 'resolved' && feedback.reply) {
        return (
            <div>
                <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm font-semibold text-accent-700 dark:text-accent-400">보낸 답변</span>
                    {feedback.repliedAt && (
                        <span className="text-xs text-surface-500 dark:text-surface-400">{formatRepliedAt(feedback)}</span>
                    )}
                </div>
                <MarkdownText
                    text={feedback.reply}
                    className="text-sm text-surface-700 dark:text-surface-300 bg-accent-50 dark:bg-accent-900/20 rounded-xl p-3 border border-accent-200 dark:border-accent-800/40"
                />
            </div>
        );
    }

    const canSend = !sending && replyText.trim().length > 0;
    const handleSend = async () => {
        if (!canSend) return;
        const ok = await onSend(feedback.id, replyText);
        if (ok) setReplyText('');
    };

    return (
        <div>
            <label htmlFor={editorId} className="block mb-2 text-sm font-semibold text-surface-700 dark:text-surface-300">
                답변 쓰기
            </label>
            <MarkdownEditor
                id={editorId}
                value={replyText}
                onChange={setReplyText}
                placeholder="답변을 쓰세요. 보내면 사용자에게 앱 알림·푸시·이메일로 갑니다."
                describedBy={helpId}
                textareaClassName="min-h-[160px]"
                maxLength={FEEDBACK_REPLY_MAX_LENGTH}
                focusOnMount={hasFinePointer()}
            />
            <div className="flex items-start justify-between gap-3 mt-1">
                <p id={helpId} className="text-xs text-surface-500 dark:text-surface-400">
                    위 단추로 서식을 넣을 수 있어요. 글자를 고른 뒤 누르면 그 글자에 적용돼요. [미리보기]에서 사용자에게 보일 모습을 확인하세요.
                </p>
                <span className="text-xs text-surface-400 dark:text-surface-500 shrink-0">
                    {replyText.length}/{FEEDBACK_REPLY_MAX_LENGTH}
                </span>
            </div>
            <div className="flex justify-end mt-2">
                <button type="button" onClick={handleSend} disabled={!canSend} className="btn-primary">
                    {sending ? (
                        <span className="flex items-center justify-center gap-2">
                            <span className="w-4 h-4 spinner" />보내는 중...
                        </span>
                    ) : '답변 보내기'}
                </button>
            </div>
        </div>
    );
}
