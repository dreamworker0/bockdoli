import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import useRequests from '../../hooks/useRequests';
import type { EmployeeRequest } from '../../types';

const STATUS_LABELS: Record<string, { text: string; color: string }> = {
    pending: { text: '대기중', color: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400' },
    approved: { text: '승인', color: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' },
    rejected: { text: '반려', color: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400' },
};

export default function RequestManager() {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams } = useTeams();
    const [selectedTeamId, setSelectedTeamId] = useState('');
    const teamId = selectedTeamId || teams[0]?.id;

    const { requests, loading, pendingRequests, approve, reject } = useRequests(orgId, { teamId });

    // 필터
    const [filter, setFilter] = useState<'all' | 'pending' | 'processed'>('pending');
    const filtered = filter === 'pending' ? pendingRequests
        : filter === 'processed' ? requests.filter(r => r.status !== 'pending')
            : requests;

    // 사유 입력 모달 상태
    const [reviewModal, setReviewModal] = useState<{
        requestId: string;
        action: 'approve' | 'reject';
    } | null>(null);
    const [reviewReason, setReviewReason] = useState('');

    const handleAction = (requestId: string, action: 'approve' | 'reject') => {
        setReviewModal({ requestId, action });
        setReviewReason('');
    };

    const handleConfirm = () => {
        if (!reviewModal) return;
        if (reviewModal.action === 'reject' && !reviewReason.trim()) return; // 반려는 사유 필수
        if (reviewModal.action === 'approve') {
            approve(reviewModal.requestId, reviewReason.trim() || undefined);
        } else {
            reject(reviewModal.requestId, reviewReason.trim());
        }
        setReviewModal(null);
        setReviewReason('');
    };

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">요청 관리</h1>
                <div className="flex items-center gap-2">
                    {teams.length > 1 && (
                        <select
                            value={teamId}
                            onChange={e => setSelectedTeamId(e.target.value)}
                            className="input-field w-36 text-sm"
                        >
                            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    )}
                    <div className="flex gap-1">
                        {(['pending', 'all', 'processed'] as const).map(f => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filter === f ? 'bg-primary-600 text-white' : 'bg-surface-100 dark:bg-surface-700 text-surface-600 dark:text-surface-300'}`}
                            >
                                {f === 'pending' ? `대기 (${pendingRequests.length})` : f === 'all' ? '전체' : '처리됨'}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>
            ) : filtered.length === 0 ? (
                <div className="glass-card p-8 text-center">
                    <div className="text-4xl mb-3">📋</div>
                    <p className="text-surface-500 dark:text-surface-400">
                        {filter === 'pending' ? '대기중인 요청이 없습니다.' : '요청 내역이 없습니다.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-2">
                    {filtered.map(req => (
                        <AdminRequestCard
                            key={req.id}
                            request={req}
                            onApprove={() => handleAction(req.id, 'approve')}
                            onReject={() => handleAction(req.id, 'reject')}
                        />
                    ))}
                </div>
            )}

            {/* 승인/반려 사유 입력 모달 */}
            {reviewModal && (
                <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setReviewModal(null)}>
                    <div className="bg-white dark:bg-surface-800 rounded-2xl shadow-xl max-w-sm w-full p-5 animate-scale-in" onClick={e => e.stopPropagation()}>
                        <h3 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-3">
                            {reviewModal.action === 'approve' ? '✅ 요청 승인' : '❌ 요청 반려'}
                        </h3>
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1.5">
                                {reviewModal.action === 'approve' ? '승인 사유 (선택)' : '반려 사유 (필수)'}
                            </label>
                            <textarea
                                value={reviewReason}
                                onChange={e => setReviewReason(e.target.value)}
                                placeholder={reviewModal.action === 'approve' ? '사유를 입력하세요...' : '반려 사유를 입력하세요...'}
                                className="input-field w-full h-24 resize-none"
                                autoFocus
                            />
                        </div>
                        <div className="flex gap-2">
                            <button
                                onClick={() => setReviewModal(null)}
                                className="btn-secondary flex-1 text-sm"
                            >
                                취소
                            </button>
                            <button
                                onClick={handleConfirm}
                                disabled={reviewModal.action === 'reject' && !reviewReason.trim()}
                                className={`flex-1 text-sm rounded-xl px-4 py-2.5 font-medium transition-colors ${reviewModal.action === 'approve'
                                        ? 'btn-primary'
                                        : 'bg-red-500 hover:bg-red-600 text-white disabled:opacity-50 disabled:cursor-not-allowed'
                                    }`}
                            >
                                {reviewModal.action === 'approve' ? '승인' : '반려'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function AdminRequestCard({ request: r, onApprove, onReject }: {
    request: EmployeeRequest;
    onApprove: () => void;
    onReject: () => void;
}) {
    const status = STATUS_LABELS[r.status] || STATUS_LABELS.pending;
    const isOvertime = r.type === 'overtime';
    const isPending = r.status === 'pending';

    return (
        <div className="glass-card p-4">
            <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-3">
                    <span className="text-xl">{isOvertime ? '⏰' : '🔄'}</span>
                    <div>
                        <p className="font-medium text-surface-900 dark:text-surface-100">
                            {isOvertime ? '연장근로 신청' : '근무변경 요청'}
                        </p>
                        <p className="text-xs text-surface-500 dark:text-surface-400">{r.date}</p>
                    </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${status.color}`}>
                    {status.text}
                </span>
            </div>

            <div className="text-sm text-surface-600 dark:text-surface-300 space-y-1 mb-3">
                {isOvertime && r.hours && <p><strong>시간:</strong> {r.hours}시간</p>}
                {!isOvertime && <p><strong>변경:</strong> {r.currentShift} → {r.requestedShift}</p>}
                <p><strong>사유:</strong> {r.reason}</p>
            </div>

            {/* 처리 사유 표시 */}
            {r.reviewReason && !isPending && (
                <div className="mb-3 p-2.5 rounded-lg bg-surface-50 dark:bg-surface-700/50 border border-surface-100 dark:border-surface-600">
                    <p className="text-xs text-surface-500 dark:text-surface-400 mb-0.5 font-medium">
                        {r.status === 'approved' ? '승인 사유' : '반려 사유'}
                    </p>
                    <p className="text-sm text-surface-700 dark:text-surface-300">{r.reviewReason}</p>
                </div>
            )}

            {isPending && (
                <div className="flex gap-2">
                    <button onClick={onApprove} className="btn-primary text-xs flex-1 py-2">승인</button>
                    <button onClick={onReject} className="btn-secondary text-xs flex-1 py-2 text-red-600 dark:text-red-400 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-900/20">반려</button>
                </div>
            )}
        </div>
    );
}
