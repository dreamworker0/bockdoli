import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useEmployeeIdentity from '../../hooks/useEmployeeIdentity';
import useRequests from '../../hooks/useRequests';
import { updateRequest } from '../../lib/firestore/requests';
import { useToast } from '../../hooks/useToast';

export default function ShiftChangeRequestForm() {
    const { orgId, teamId, employeeId } = useEmployeeIdentity();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { showToast } = useToast();

    const { submitRequest } = useRequests(orgId, { employeeId });

    const editId = searchParams.get('edit');
    const isEditMode = !!editId;

    const [date, setDate] = useState(searchParams.get('date') || new Date().toISOString().slice(0, 10));
    const [currentShift, setCurrentShift] = useState(searchParams.get('current') || '');
    const [requestedShift, setRequestedShift] = useState(searchParams.get('requested') || '');
    const [reason, setReason] = useState(searchParams.get('reason') || '');
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!employeeId || !teamId || !reason.trim()) return;
        setSubmitting(true);

        if (isEditMode && orgId && editId) {
            try {
                await updateRequest(orgId, editId, {
                    date,
                    currentShift,
                    requestedShift,
                    reason: reason.trim(),
                });
                showToast('요청이 수정되었습니다.', 'success');
                navigate(-1);
            } catch (err) {
                console.error('수정 실패:', err);
                showToast('수정에 실패했습니다.', 'error');
            }
        } else {
            const id = await submitRequest({
                type: 'shiftChange',
                employeeId,
                teamId,
                date,
                currentShift,
                requestedShift,
                reason: reason.trim(),
            });
            if (id) navigate(-1);
        }

        setSubmitting(false);
    };

    return (
        <div className="max-w-md mx-auto space-y-4">
            <div className="flex items-center gap-3">
                <button onClick={() => navigate(-1)} className="btn-icon" aria-label="뒤로 가기">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                </button>
                <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">
                    {isEditMode ? '근무변경 수정' : '근무변경 요청'}
                </h1>
            </div>

            <form onSubmit={handleSubmit} className="glass-card p-5 space-y-4">
                <div>
                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">날짜</label>
                    <input type="date" value={date} onChange={e => setDate(e.target.value)} className="input-field" required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">현재 근무</label>
                        <input
                            type="text"
                            value={currentShift}
                            onChange={e => setCurrentShift(e.target.value)}
                            className="input-field"
                            placeholder="예: 주"
                            required
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">희망 근무</label>
                        <input
                            type="text"
                            value={requestedShift}
                            onChange={e => setRequestedShift(e.target.value)}
                            className="input-field"
                            placeholder="예: 야"
                            required
                        />
                    </div>
                </div>
                <div>
                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">사유</label>
                    <textarea
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                        className="input-field h-24 resize-none"
                        placeholder="근무 변경이 필요한 사유를 입력하세요."
                        required
                    />
                </div>
                <button type="submit" disabled={submitting} className="btn-primary w-full">
                    {submitting ? '처리 중...' : isEditMode ? '수정하기' : '요청하기'}
                </button>
            </form>
        </div>
    );
}
