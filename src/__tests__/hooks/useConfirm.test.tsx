import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useState } from 'react';
import { ConfirmProviderWrapper, useConfirm } from '../../hooks/useConfirm';
import ConfirmModal from '../../components/common/ConfirmModal';

/** 렌더 직후 setTimeout(0)으로 옮기는 포커스를 기다린다 */
async function flushFocus() {
    await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
    });
}

function ConfirmTrigger({ onResult }: { onResult: (v: boolean) => void }) {
    const { confirm } = useConfirm();
    return (
        <button onClick={async () => onResult(await confirm({ title: '삭제', message: '정말 삭제할까요?' }))}>
            열기
        </button>
    );
}

describe('ConfirmModal 접근성', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('열리면 취소 버튼에 포커스, 닫히면 연 버튼으로 포커스가 돌아온다', async () => {
        const onResult = vi.fn();
        render(
            <ConfirmProviderWrapper>
                <ConfirmTrigger onResult={onResult} />
            </ConfirmProviderWrapper>
        );
        const opener = screen.getByRole('button', { name: '열기' });
        opener.focus();
        fireEvent.click(opener);
        await flushFocus();

        const dialog = screen.getByRole('dialog', { name: '삭제' });
        expect(dialog).toHaveAccessibleDescription('정말 삭제할까요?');
        expect(screen.getByRole('button', { name: '취소' })).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Escape' });
        await flushFocus();

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(opener).toHaveFocus();
        expect(onResult).toHaveBeenCalledWith(false);
    });

    it('Tab·Shift+Tab이 모달 안에서 순환한다', async () => {
        render(<ConfirmModal open title="확인" message="계속할까요?" />);
        await flushFocus();
        const cancel = screen.getByRole('button', { name: '취소' });
        const ok = screen.getByRole('button', { name: '확인' });

        ok.focus();
        fireEvent.keyDown(window, { key: 'Tab' });
        expect(cancel).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
        expect(ok).toHaveFocus();
    });

    it('입력형은 라벨과 연결된 입력란에 포커스하고 값을 넘긴다', async () => {
        const onConfirm = vi.fn();
        render(
            <ConfirmModal open type="input" title="신청 거절" inputLabel="반려 사유" confirmText="거절" onConfirm={onConfirm} />
        );
        await flushFocus();

        const input = screen.getByLabelText('반려 사유');
        expect(input).toHaveFocus();
        fireEvent.change(input, { target: { value: '서류 미비' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(onConfirm).toHaveBeenCalledWith('서류 미비');
    });

    it('모달이 두 개 떠도 제목 id가 겹치지 않는다', () => {
        function Two() {
            const [open] = useState(true);
            return (
                <>
                    <ConfirmModal open={open} title="첫째" />
                    <ConfirmModal open={open} title="둘째" />
                </>
            );
        }
        render(<Two />);
        expect(screen.getByRole('dialog', { name: '첫째' })).toBeInTheDocument();
        expect(screen.getByRole('dialog', { name: '둘째' })).toBeInTheDocument();
    });

    it('Provider 밖에서 호출하면 브라우저 confirm 없이 취소로 처리한다', async () => {
        const nativeConfirm = vi.spyOn(window, 'confirm');
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const onResult = vi.fn();
        render(<ConfirmTrigger onResult={onResult} />);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: '열기' }));
        });

        expect(onResult).toHaveBeenCalledWith(false);
        expect(nativeConfirm).not.toHaveBeenCalled();
    });
});
