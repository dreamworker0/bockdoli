/* eslint-disable react-refresh/only-export-components */
/**
 * useConfirm — Promise 기반 확인 모달 Context 훅
 * useToast 패턴과 동일: Context + Provider + hook
 */
import { createContext, useContext, useState, useCallback, useRef } from 'react';
import ConfirmModal from '../components/common/ConfirmModal';

interface ConfirmOptions {
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    confirmColor?: 'primary' | 'danger' | 'warning';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<{ confirm: ConfirmFn } | null>(null);

export function ConfirmProviderWrapper({ children }: { children: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const [options, setOptions] = useState<ConfirmOptions>({});
    const resolveRef = useRef<((value: boolean) => void) | null>(null);

    const confirm = useCallback<ConfirmFn>((opts) => {
        setOptions(opts);
        setOpen(true);
        return new Promise<boolean>((resolve) => {
            resolveRef.current = resolve;
        });
    }, []);

    const handleConfirm = useCallback(() => {
        setOpen(false);
        resolveRef.current?.(true);
        resolveRef.current = null;
    }, []);

    const handleCancel = useCallback(() => {
        setOpen(false);
        resolveRef.current?.(false);
        resolveRef.current = null;
    }, []);

    return (
        <ConfirmContext.Provider value={{ confirm }}>
            {children}
            <ConfirmModal
                open={open}
                title={options.title}
                message={options.message}
                inputLabel={undefined}
                confirmText={options.confirmText || '확인'}
                cancelText={options.cancelText || '취소'}
                confirmColor={options.confirmColor || 'primary'}
                onConfirm={handleConfirm}
                onCancel={handleCancel}
            />
        </ConfirmContext.Provider>
    );
}

export function useConfirm() {
    const context = useContext(ConfirmContext);
    if (!context) {
        // Provider 밖 호출 — 앱은 main.tsx에서 전체를 감싸므로 정상 흐름에선 오지 않는다.
        // 브라우저 기본 confirm()은 쓰지 않는다(프로젝트 규칙). 확인 UI 없이 진행하지 않도록 항상 '취소'로 처리한다.
        return {
            confirm: async (opts: ConfirmOptions) => {
                console.error('useConfirm: ConfirmProviderWrapper 밖에서 호출됐습니다. 확인 없이 취소로 처리합니다.', opts.title);
                return false;
            },
        };
    }
    return context;
}
