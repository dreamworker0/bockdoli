import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { FormEvent } from 'react';

// ── Firebase 의존성 모킹 ──
const submitCallable = vi.fn();
const uploadBytes = vi.fn();
const getDownloadURL = vi.fn();
const updateOrganization = vi.fn();

vi.mock('../../lib/firebase', () => ({ auth: { currentUser: { uid: 'anon1', isAnonymous: true } } }));
vi.mock('../../lib/firebaseStorage', () => ({ storage: {} }));
vi.mock('../../lib/auth', () => ({ logout: vi.fn(() => Promise.resolve()) }));
vi.mock('../../lib/firestore', () => ({ updateOrganization: (...args: unknown[]) => updateOrganization(...args) }));
vi.mock('firebase/auth', () => ({ signInAnonymously: vi.fn(() => Promise.resolve()) }));
vi.mock('firebase/functions', () => ({
    getFunctions: vi.fn(() => ({})),
    httpsCallable: vi.fn(() => submitCallable),
}));
vi.mock('firebase/storage', () => ({
    ref: vi.fn((_storage: unknown, path: string) => ({ path })),
    uploadBytes: (...args: unknown[]) => uploadBytes(...args),
    getDownloadURL: (...args: unknown[]) => getDownloadURL(...args),
}));

import useOrgApplication from '../../hooks/useOrgApplication';

const submitEvent = { preventDefault: () => {} } as unknown as FormEvent;

/** PDF는 이미지 압축(canvas)을 거치지 않아 jsdom에서 그대로 업로드 경로를 탄다 */
function setupHook() {
    const hook = renderHook(() => useOrgApplication());
    const file = new File(['%PDF'], 'doc.pdf', { type: 'application/pdf', lastModified: 1 });
    act(() => {
        for (const [name, value] of [['orgName', '행복복지관'], ['applicantName', '홍길동'], ['applicantEmail', 'hong@example.com']]) {
            hook.result.current.handleChange({ target: { name, value } } as never);
        }
        hook.result.current.handlePhoneChange({ target: { value: '01012345678' } } as never);
        hook.result.current.handleImageChange({ target: { files: [file] } } as never);
    });
    return hook;
}

describe('useOrgApplication — 휴대폰 번호 검증', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        URL.createObjectURL = vi.fn(() => 'blob:preview');
    });

    it('승인 결과를 알림톡으로 보내므로 유선 번호는 서버 호출 전에 막는다', async () => {
        const hook = setupHook();
        act(() => hook.result.current.handlePhoneChange({ target: { value: '0212345678' } } as never));

        await act(() => hook.result.current.handleSubmit(submitEvent));

        expect(submitCallable).not.toHaveBeenCalled();
        expect(hook.result.current.error).toContain('휴대폰 번호');
    });

    it('휴대폰 번호를 비우면 필수 항목 안내를 띄운다', async () => {
        const hook = setupHook();
        act(() => hook.result.current.handlePhoneChange({ target: { value: '' } } as never));

        await act(() => hook.result.current.handleSubmit(submitEvent));

        expect(submitCallable).not.toHaveBeenCalled();
        expect(hook.result.current.error).toContain('필수 항목');
    });
});

describe('useOrgApplication — 실패 후 재시도', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        URL.createObjectURL = vi.fn(() => 'blob:preview');
        submitCallable.mockResolvedValue({ data: { orgId: 'org1' } });
        getDownloadURL.mockResolvedValue('https://firebasestorage.googleapis.com/v0/b/b/o/organizations%2Forg1%2FuniqueNumberImage.pdf');
        updateOrganization.mockResolvedValue(undefined);
    });

    it('서류 업로드가 실패한 뒤 다시 제출하면 새 신청서를 만들지 않고 이어서 진행한다', async () => {
        uploadBytes.mockRejectedValueOnce({ code: 'storage/retry-limit-exceeded' }).mockResolvedValueOnce(undefined);
        const hook = setupHook();

        await act(() => hook.result.current.handleSubmit(submitEvent));
        expect(hook.result.current.success).toBe(false);
        expect(hook.result.current.error).toContain('이어서 진행');

        await act(() => hook.result.current.handleSubmit(submitEvent));
        expect(submitCallable).toHaveBeenCalledTimes(1);
        expect(uploadBytes).toHaveBeenCalledTimes(2);
        expect(updateOrganization).toHaveBeenCalledWith('org1', expect.objectContaining({ uniqueNumberImageUrl: expect.any(String) }));
        expect(hook.result.current.success).toBe(true);
    });

    it('업로드는 끝났고 URL 저장만 실패했으면 재시도 때 업로드를 건너뛴다', async () => {
        uploadBytes.mockResolvedValue(undefined);
        updateOrganization.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(undefined);
        const hook = setupHook();

        await act(() => hook.result.current.handleSubmit(submitEvent));
        await act(() => hook.result.current.handleSubmit(submitEvent));

        expect(submitCallable).toHaveBeenCalledTimes(1);
        expect(uploadBytes).toHaveBeenCalledTimes(1);
        expect(hook.result.current.success).toBe(true);
    });

    it('이미 올라간 파일 때문에 재업로드가 거부되면 기존 파일 URL로 이어간다', async () => {
        // 1차: 업로드 성공 후 URL 조회 실패 → 2차: 덮어쓰기 거부(storage/unauthorized) → 기존 URL 사용
        uploadBytes.mockResolvedValueOnce(undefined).mockRejectedValueOnce({ code: 'storage/unauthorized' });
        getDownloadURL.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce('https://existing');
        const hook = setupHook();

        await act(() => hook.result.current.handleSubmit(submitEvent));
        await act(() => hook.result.current.handleSubmit(submitEvent));

        expect(submitCallable).toHaveBeenCalledTimes(1);
        expect(updateOrganization).toHaveBeenCalledWith('org1', { uniqueNumberImageUrl: 'https://existing' });
        expect(hook.result.current.success).toBe(true);
    });

    it('입력값을 바꿔 다시 제출하면 새 신청으로 처리한다', async () => {
        uploadBytes.mockRejectedValueOnce({ code: 'storage/unknown' }).mockResolvedValue(undefined);
        submitCallable.mockResolvedValueOnce({ data: { orgId: 'org1' } }).mockResolvedValueOnce({ data: { orgId: 'org2' } });
        const hook = setupHook();

        await act(() => hook.result.current.handleSubmit(submitEvent));
        act(() => hook.result.current.handleChange({ target: { name: 'orgName', value: '다른복지관' } } as never));
        await act(() => hook.result.current.handleSubmit(submitEvent));

        expect(submitCallable).toHaveBeenCalledTimes(2);
        expect(updateOrganization).toHaveBeenCalledWith('org2', expect.anything());
    });

    it('12시간이 지난 시도는 이어쓰지 않고 새 신청으로 시작한다 (서버가 방치 신청을 지웠을 수 있음)', async () => {
        const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
        uploadBytes.mockRejectedValueOnce({ code: 'storage/unknown' }).mockResolvedValue(undefined);
        submitCallable.mockResolvedValueOnce({ data: { orgId: 'org1' } }).mockResolvedValueOnce({ data: { orgId: 'org2' } });
        const hook = setupHook();

        await act(() => hook.result.current.handleSubmit(submitEvent));
        now.mockReturnValue(1_000_000 + 13 * 60 * 60 * 1000);
        await act(() => hook.result.current.handleSubmit(submitEvent));

        expect(submitCallable).toHaveBeenCalledTimes(2);
        expect(updateOrganization).toHaveBeenCalledWith('org2', expect.anything());
        now.mockRestore();
    });

    it('신청서 생성 전에 실패하면 일반 오류 안내를 보여 준다', async () => {
        submitCallable.mockRejectedValueOnce({ code: 'functions/internal', message: 'x' });
        const hook = setupHook();

        await act(() => hook.result.current.handleSubmit(submitEvent));

        expect(hook.result.current.error).toBe('신청 중 오류가 발생했습니다. 다시 시도해주세요.');
        expect(uploadBytes).not.toHaveBeenCalled();
    });
});
