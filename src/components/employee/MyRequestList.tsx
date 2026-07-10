import { useNavigate } from 'react-router-dom';
import useEmployeeIdentity from '../../hooks/useEmployeeIdentity';
import useRequests from '../../hooks/useRequests';
import { useConfirm } from '../../hooks/useConfirm';
import type { EmployeeRequest } from '../../types';

// eslint-disable-next-line react-refresh/only-export-components -- shared constant
export const STATUS_LABELS: Record<string, { text: string; color: string }> = {
    pending: { text: '대기중', color: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400' },
    approved: { text: '승인', color: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' },
    rejected: { text: '반려', color: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' },
};

export default function MyRequestList() {
    const { orgId, employeeId } = useEmployeeIdentity();
    const navigate = useNavigate();
    const { requests, loading, removeRequest } = useRequests(orgId, { employeeId });
    const { confirm } = useConfirm();

    const handleDelete = async (req: EmployeeRequest) => {
        const ok = await confirm({ title: '요청 삭제', message: '이 요청을 삭제하시겠습니까?', confirmText: '삭제', confirmColor: 'danger' });
        if (!ok) return;
        await removeRequest(req.id);
    };

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="max-w-md mx-auto space-y-4">
            <div className="flex items-center justify-between">
                <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">내 요청</h1>
                <div className="flex gap-2">
                    <button onClick={() => navigate('/employee/requests/overtime')} className="btn-secondary text-xs">+ 연장근로</button>
                    <button onClick={() => navigate('/employee/requests/shift-change')} className="btn-secondary text-xs">+ 근무변경</button>
                </div>
            </div>

            {requests.length === 0 ? (
                <div className="glass-card p-8 text-center">
                    <div className="text-4xl mb-3">📋</div>
                    <p className="text-surface-500 dark:text-surface-400">제출한 요청이 없습니다.</p>
                </div>
            ) : (
                <div className="space-y-2">
                    {requests.map(req => (
                        <RequestCard key={req.id} request={req} onDelete={() => handleDelete(req)} />
                    ))}
                </div>
            )}
        </div>
    );
}

interface RequestCardProps {
    request: EmployeeRequest;
    onDelete?: () => void;
}

export function RequestCard({ request: r, onDelete }: RequestCardProps) {
    const navigate = useNavigate();
    const status = STATUS_LABELS[r.status] || STATUS_LABELS.pending;
    const isOvertime = r.type === 'overtime';
    const isPending = r.status === 'pending';

    const handleEdit = () => {
        if (isOvertime) {
            navigate(`/employee/requests/overtime?edit=${r.id}&date=${r.date}&hours=${r.hours || 1}&reason=${encodeURIComponent(r.reason || '')}`);
        } else {
            navigate(`/employee/requests/shift-change?edit=${r.id}&date=${r.date}&current=${r.currentShift || ''}&requested=${r.requestedShift || ''}&reason=${encodeURIComponent(r.reason || '')}`);
        }
    };

    return (
        <div className="glass-card p-4">
            <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                    <span className="text-lg">{isOvertime ? '⏰' : '🔄'}</span>
                    <div>
                        <p className="font-medium text-surface-900 dark:text-surface-100 text-sm">
                            {isOvertime ? '연장근로' : '근무변경'}
                        </p>
                        <p className="text-xs text-surface-500 dark:text-surface-400">{r.date}</p>
                    </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${status.color}`}>
                    {status.text}
                </span>
            </div>
            <div className="text-xs text-surface-600 dark:text-surface-300 space-y-1">
                {isOvertime && r.hours && <p>시간: {r.hours}시간</p>}
                {!isOvertime && <p>{r.currentShift} → {r.requestedShift}</p>}
                <p className="text-surface-500 dark:text-surface-400">{r.reason}</p>
            </div>
            {r.reviewReason && r.status !== 'pending' && (
                <div className="mt-2 p-2 rounded-lg bg-surface-50 dark:bg-surface-700/50 border border-surface-100 dark:border-surface-600">
                    <p className="text-[11px] text-surface-400 dark:text-surface-500 font-medium mb-0.5">
                        {r.status === 'approved' ? '승인 사유' : '반려 사유'}
                    </p>
                    <p className="text-xs text-surface-700 dark:text-surface-300">{r.reviewReason}</p>
                </div>
            )}
            {isPending && (
                <div className="flex gap-2 mt-3 pt-3 border-t border-surface-100 dark:border-surface-700">
                    <button
                        onClick={handleEdit}
                        className="flex-1 text-xs py-1.5 rounded-lg bg-surface-100 dark:bg-surface-700 text-surface-600 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-600 transition-colors font-medium"
                    >
                        수정
                    </button>
                    <button
                        onClick={onDelete}
                        className="flex-1 text-xs py-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors font-medium"
                    >
                        삭제
                    </button>
                </div>
            )}
        </div>
    );
}
