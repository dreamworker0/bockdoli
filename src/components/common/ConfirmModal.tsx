/**
 * ConfirmModal — 범용 확인/입력 모달
 * - type="confirm": 단순 확인/취소 (삭제, 복원 등)
 * - type="input": 텍스트 입력 + 확인/취소 (반려 사유 등)
 *
 * 접근성: 열릴 때 포커스를 모달 안으로 옮기고(입력형은 입력란, 확인형은 덜 위험한 취소 버튼),
 * Tab/Shift+Tab을 모달 안에서 순환시키며, 닫히면 열기 전 포커스로 되돌린다.
 */
import { useState, useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export type ConfirmColor = 'primary' | 'danger' | 'warning';

interface ConfirmModalProps {
    open: boolean;
    title?: string;
    message?: string;
    type?: 'confirm' | 'input';
    inputLabel?: string;
    inputPlaceholder?: string;
    inputDefault?: string;
    confirmText?: string;
    cancelText?: string;
    confirmColor?: ConfirmColor;
    onConfirm?: (value?: string) => void;
    onCancel?: () => void;
}

export default function ConfirmModal({
    open,
    title,
    message,
    type = 'confirm',          // 'confirm' | 'input'
    inputLabel,                // input 타입일 때 라벨
    inputPlaceholder = '',     // input 타입일 때 플레이스홀더
    inputDefault = '',         // input 타입일 때 기본값
    confirmText = '확인',
    cancelText = '취소',
    confirmColor = 'primary',  // 'primary' | 'danger' | 'warning'
    onConfirm,
    onCancel,
}: ConfirmModalProps) {
    const [inputValue, setInputValue] = useState(inputDefault);
    const inputRef = useRef<HTMLInputElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const dialogRef = useRef<HTMLDivElement>(null);
    // 한 화면에 모달이 여러 개 있어도 id가 겹치지 않게 인스턴스마다 생성
    const baseId = useId();
    const titleId = `${baseId}-title`;
    const descId = `${baseId}-desc`;
    const inputId = `${baseId}-input`;

    // 모달 열릴 때 기본값 초기화 + 포커스 이동, 닫힐 때 이전 포커스 복원
    /* eslint-disable react-hooks/set-state-in-effect -- 모달 open 시 초기값 동기화 의도적 패턴 */
    useEffect(() => {
        if (!open) return;
        setInputValue(inputDefault);
        const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        // 렌더 직후 포커스 — 입력형은 입력란, 확인형은 실수로 확정하지 않도록 취소 버튼
        const timer = setTimeout(() => {
            (type === 'input' ? inputRef.current : cancelRef.current)?.focus();
        }, 0);
        return () => {
            clearTimeout(timer);
            if (previouslyFocused?.isConnected) previouslyFocused.focus();
        };
    }, [open, inputDefault, type]);
    /* eslint-enable react-hooks/set-state-in-effect */

    // ESC 키로 닫기 + Tab 포커스 트랩
    useEffect(() => {
        if (!open) return;
        const handleKeyDown = (e: globalThis.KeyboardEvent) => {
            if (e.key === 'Escape') {
                onCancel?.();
                return;
            }
            if (e.key !== 'Tab' || !dialogRef.current) return;
            const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
            if (items.length === 0) return;
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            const inside = active instanceof Node && dialogRef.current.contains(active);
            if (e.shiftKey && (active === first || !inside)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (active === last || !inside)) {
                e.preventDefault();
                first.focus();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, onCancel]);

    if (!open) return null;

    const handleConfirm = () => {
        if (type === 'input') {
            onConfirm?.(inputValue);
        } else {
            onConfirm?.();
        }
    };

    const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') handleConfirm();
    };

    const btnColors: Record<ConfirmColor, string> = {
        primary: 'btn-primary',
        danger: 'bg-red-500 hover:bg-red-600 text-white dark:bg-red-600 dark:hover:bg-red-700',
        warning: 'bg-amber-500 hover:bg-amber-600 text-white dark:bg-amber-600 dark:hover:bg-amber-700',
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onCancel} role="presentation">
            <div
                ref={dialogRef}
                className="glass-card p-6 w-full max-w-sm animate-scale-in"
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                aria-label={title ? undefined : (inputLabel || confirmText)}
                aria-describedby={message ? descId : undefined}
            >
                {title && (
                    <h3 id={titleId} className="text-lg font-semibold text-surface-900 dark:text-surface-100 mb-2">{title}</h3>
                )}
                {message && (
                    <p id={descId} className="text-sm text-surface-600 dark:text-surface-300 mb-4 whitespace-pre-line">{message}</p>
                )}
                {type === 'input' && (
                    <div className="mb-4">
                        {inputLabel && <label htmlFor={inputId} className="label">{inputLabel}</label>}
                        <input
                            ref={inputRef}
                            id={inputId}
                            aria-label={inputLabel ? undefined : (inputPlaceholder || title || '입력')}
                            type="text"
                            value={inputValue}
                            onChange={e => setInputValue(e.target.value)}
                            onKeyDown={handleKeyDown}
                            className="input"
                            placeholder={inputPlaceholder}
                        />
                    </div>
                )}
                <div className="flex gap-3">
                    <button ref={cancelRef} type="button" onClick={onCancel} className="btn-secondary flex-1">{cancelText}</button>
                    <button
                        type="button"
                        onClick={handleConfirm}
                        className={`flex-1 px-4 py-2.5 rounded-xl font-medium transition-all ${btnColors[confirmColor] || btnColors.primary}`}
                    >
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}
