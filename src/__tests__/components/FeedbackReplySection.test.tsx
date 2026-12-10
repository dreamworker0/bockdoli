import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FeedbackReplySection from '../../components/superAdmin/FeedbackReplySection';
import type { Feedback } from '../../types';

/** 운영자 답변 영역 — 답변 전에는 편집기, 답변 후에는 보낸 답변을 서식대로 */
const base: Feedback = { id: 'f1', status: 'unread', message: '질문' };

describe('FeedbackReplySection', () => {
    it('답변 전: 서식 편집기가 있고, 쓴 답변을 보내면 칸이 비워진다', async () => {
        const onSend = vi.fn().mockResolvedValue(true);
        render(<FeedbackReplySection feedback={base} sending={false} onSend={onSend} />);
        expect(screen.getByRole('toolbar', { name: '서식' })).toBeInTheDocument();

        const send = screen.getByRole('button', { name: '답변 보내기' });
        expect(send).toBeDisabled();

        const box = screen.getByLabelText('답변 쓰기') as HTMLTextAreaElement;
        fireEvent.change(box, { target: { value: '**확인**했습니다' } });
        fireEvent.click(send);
        expect(onSend).toHaveBeenCalledWith('f1', '**확인**했습니다');
        await waitFor(() => expect(box.value).toBe(''));
    });

    it('발송에 실패하면 쓴 답변을 남긴다', async () => {
        const onSend = vi.fn().mockResolvedValue(false);
        render(<FeedbackReplySection feedback={base} sending={false} onSend={onSend} />);
        const box = screen.getByLabelText('답변 쓰기') as HTMLTextAreaElement;
        fireEvent.change(box, { target: { value: '답' } });
        fireEvent.click(screen.getByRole('button', { name: '답변 보내기' }));
        await waitFor(() => expect(onSend).toHaveBeenCalled());
        expect(box.value).toBe('답');
    });

    it('답변 후: 편집기 없이 보낸 답변을 서식대로 보여 준다', () => {
        render(
            <FeedbackReplySection
                feedback={{ ...base, status: 'resolved', reply: '**반영**했습니다\n- 다음 배포' }}
                sending={false}
                onSend={vi.fn()}
            />,
        );
        expect(screen.queryByRole('toolbar')).toBeNull();
        expect(screen.getByText('반영').tagName).toBe('STRONG');
        expect(screen.getByRole('listitem')).toHaveTextContent('다음 배포');
    });
});
