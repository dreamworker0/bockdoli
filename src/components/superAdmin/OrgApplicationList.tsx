import { useState, useEffect } from 'react';
import { subscribePendingOrganizations, subscribeRejectedOrganizations, rejectOrganization, deleteOrganization, createNotification, updateOrganization, generateInviteCode } from '../../lib/firestore';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebaseDb';

import OrgAppCard, { type OrgApp, type AppAction } from './OrgAppCard';
import ConfirmModal from '../common/ConfirmModal';
import { useToast } from '../../hooks/useToast';
import { useConfirm } from '../../hooks/useConfirm';

/** 신청일시(Timestamp | Date | 직렬화값) → 'YYYY-MM-DD' 문자열 */
function formatAppliedDate(createdAt: unknown): string {
    if (!createdAt) return '-';
    const d = (createdAt as { toDate?: () => Date })?.toDate
        ? (createdAt as { toDate: () => Date }).toDate()
        : new Date(createdAt as string | number | Date);
    if (Number.isNaN(d.getTime())) return '-';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function OrgApplicationList({ onCountChange }: { onCountChange?: () => void }) {
    const [tab, setTab] = useState<'pending' | 'rejected'>('pending');
    const [applications, setApplications] = useState<OrgApp[]>([]);
    const [rejectedApps, setRejectedApps] = useState<OrgApp[]>([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState<Record<string, AppAction>>({});
    const [selectedApp, setSelectedApp] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    // 반려 사유 입력 모달 대상 (null이면 닫힘)
    const [rejectTarget, setRejectTarget] = useState<OrgApp | null>(null);
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    // Firestore 실시간 구독 — 신청이 들어오면 즉시 목록 갱신
    useEffect(() => {
        let pendingReady = false;
        let rejectedReady = false;
        const checkReady = () => {
            if (pendingReady && rejectedReady) setLoading(false);
        };

        const unsubPending = subscribePendingOrganizations((pending) => {
            setApplications(pending as OrgApp[]);
            pendingReady = true;
            checkReady();
            onCountChange?.();
        });

        const unsubRejected = subscribeRejectedOrganizations((rejected) => {
            setRejectedApps(rejected as OrgApp[]);
            rejectedReady = true;
            checkReady();
        });

        return () => {
            unsubPending();
            unsubRejected();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- onCountChange는 초기 마운트 시에만 바인딩
    }, []);

    const handleApprove = async (app: OrgApp) => {
        setActionLoading(prev => ({ ...prev, [app.id]: 'approve' }));
        try {
            const inviteCode = generateInviteCode();
            await updateOrganization(app.id, {
                status: 'approved',
                approvedAt: new Date(),
                inviteCode,
            });

            const usersQuery = query(
                collection(db, 'users'),
                where('organizationId', '==', app.id),
                where('role', '==', 'admin')
            );
            const usersSnap = await getDocs(usersQuery);
            for (const userDoc of usersSnap.docs) {
                const { updateUser } = await import('../../lib/firestore');
                await updateUser(userDoc.id, { organizationStatus: 'approved' });

                await createNotification({
                    targetUid: userDoc.id,
                    type: 'approval',
                    title: '기관 승인 완료',
                    message: `${app.name} 기관이 승인되었습니다. 초대 코드: ${inviteCode}`,
                    organizationId: app.id,
                });
            }

            // 승인 안내 발송 (이메일 + 알림톡 병행, 서버 콜러블). 실패해도 승인은 유지
            try {
                if (app.applicantEmail) {
                    const { getFunctions, httpsCallable } = await import('firebase/functions');
                    const functions = getFunctions(undefined, 'asia-northeast3');
                    const sendApproval = httpsCallable<
                        { email: string; orgName: string; inviteCode: string; phone?: string; applicantName?: string },
                        { success: boolean; emailSent: boolean; alimtalkSent: boolean }
                    >(functions, 'sendOrgApprovalEmail');
                    await sendApproval({
                        email: app.applicantEmail,
                        orgName: app.name,
                        inviteCode,
                        phone: app.applicantPhone,
                        applicantName: app.applicantName,
                    });
                } else {
                    showToast('신청자 이메일 정보가 없어서 승인 안내를 보내지 못했습니다.', 'warning');
                }
            } catch (notifyErr) {
                console.warn('승인 안내 발송 실패 (승인은 완료됨):', notifyErr);
                showToast(`승인은 완료되었지만, 안내 발송에 실패했습니다.\n초대코드: ${inviteCode}`, 'warning');
            }


        } catch (err) {
            console.error('승인 실패:', err);
        } finally {
            setActionLoading(prev => ({ ...prev, [app.id]: null }));
        }
    };

    // 거절 버튼 → 사유 입력 모달 열기
    const handleReject = (app: OrgApp) => {
        setRejectTarget(app);
    };

    // 사유 입력 모달 확인 → 실제 거절 처리 + 반려 안내 발송(이메일 + 알림톡)
    const confirmReject = async (rawReason?: string) => {
        const app = rejectTarget;
        setRejectTarget(null);
        if (!app) return;

        const reason = (rawReason ?? '').trim() || '신청 요건을 충족하지 않았습니다.';

        setActionLoading(prev => ({ ...prev, [app.id]: 'reject' }));
        try {
            await rejectOrganization(app.id, reason);

            const usersQuery = query(
                collection(db, 'users'),
                where('organizationId', '==', app.id),
                where('role', '==', 'admin')
            );
            const usersSnap = await getDocs(usersQuery);
            for (const userDoc of usersSnap.docs) {
                await createNotification({
                    targetUid: userDoc.id,
                    type: 'rejection',
                    title: '기관 승인 거절',
                    message: `${app.name} 기관 신청이 거절되었습니다.\n사유: ${reason}`,
                    organizationId: app.id,
                });
            }

            // 반려 안내 발송 (이메일 + 알림톡 병행, 서버 콜러블). 실패해도 거절은 유지
            try {
                if (app.applicantEmail || app.applicantPhone) {
                    const { getFunctions, httpsCallable } = await import('firebase/functions');
                    const functions = getFunctions(undefined, 'asia-northeast3');
                    const sendRejection = httpsCallable<
                        { email?: string; phone?: string; orgName: string; applicantName?: string; appliedDate: string; reason: string },
                        { success: boolean; emailSent: boolean; alimtalkSent: boolean }
                    >(functions, 'sendOrgRejectionNotice');
                    await sendRejection({
                        email: app.applicantEmail,
                        phone: app.applicantPhone,
                        orgName: app.name,
                        applicantName: app.applicantName,
                        appliedDate: formatAppliedDate(app.createdAt),
                        reason,
                    });
                }
            } catch (notifyErr) {
                console.warn('반려 안내 발송 실패 (거절은 완료됨):', notifyErr);
                showToast('거절은 완료되었지만, 안내 발송에 실패했습니다.', 'warning');
            }
        } catch (err) {
            console.error('거절 실패:', err);
        } finally {
            setActionLoading(prev => ({ ...prev, [app.id]: null }));
        }
    };

    const handleDelete = async (app: OrgApp) => {
        if (!(await confirm({ title: '신청 기록 삭제', message: `${app.name} 기관의 신청 기록을 완전히 삭제하시겠습니까?`, confirmColor: 'danger', confirmText: '삭제' }))) return;

        setActionLoading(prev => ({ ...prev, [app.id]: 'delete' }));
        try {
            await deleteOrganization(app.id);

        } catch (err) {
            console.error('삭제 실패:', err);
        } finally {
            setActionLoading(prev => ({ ...prev, [app.id]: null }));
        }
    };

    // AI 재분석 — Cloud Function 호출
    const handleAiReanalyze = async (app: OrgApp) => {
        setActionLoading(prev => ({ ...prev, [app.id]: 'ai' }));
        try {
            const { getFunctions, httpsCallable } = await import('firebase/functions');
            const functions = getFunctions(undefined, 'asia-northeast3');
            const analyze = httpsCallable(functions, 'manualAnalyzeDocument');
            await analyze({ orgId: app.id });
            showToast('AI 분석이 완료되었습니다.', 'success');
        } catch (err: unknown) {
            console.error('AI 분석 실패:', err);
            showToast('AI 분석 실패: ' + ((err as Error).message || '알 수 없는 오류'), 'error');
        } finally {
            setActionLoading(prev => ({ ...prev, [app.id]: null }));
        }
    };

    const rawList = tab === 'pending' ? applications : rejectedApps;
    const currentList = rawList.filter(app => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            app.name?.toLowerCase().includes(q) ||
            app.applicantName?.toLowerCase().includes(q) ||
            app.applicantEmail?.toLowerCase().includes(q) ||
            app.applicantPhone?.includes(q) ||
            app.uniqueNumber?.toLowerCase().includes(q) ||
            app.address?.toLowerCase().includes(q)
        );
    });

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 spinner" />
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto animate-fade-in">
            <div className="mb-6">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">기관 신청 관리</h1>
                <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">기관 신청을 검토하고 관리하세요</p>
            </div>

            {/* 탭 */}
            <div className="flex gap-1 mb-4 bg-surface-100 dark:bg-surface-800 rounded-xl p-1">
                <button
                    onClick={() => setTab('pending')}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${tab === 'pending'
                        ? 'bg-white dark:bg-surface-700 text-surface-900 dark:text-surface-100 shadow-xs'
                        : 'text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:text-surface-300'
                        }`}
                >
                    대기 중 {applications.length > 0 && (
                        <span className="ml-1 inline-flex items-center justify-center w-5 h-5 text-xs rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300">
                            {applications.length}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => setTab('rejected')}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all ${tab === 'rejected'
                        ? 'bg-white dark:bg-surface-700 text-red-600 dark:text-red-400 shadow-xs'
                        : 'text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:text-surface-300'
                        }`}
                >
                    거절됨 {rejectedApps.length > 0 && (
                        <span className="ml-1 inline-flex items-center justify-center w-5 h-5 text-xs rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300">
                            {rejectedApps.length}
                        </span>
                    )}
                </button>
            </div>

            {/* 검색 */}
            {(applications.length > 0 || rejectedApps.length > 0) && (
                <div className="mb-4">
                    <div className="relative">
                        <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
                        </svg>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="input pl-10"
                            placeholder="기관명, 신청자, 이메일, 전화번호 검색"
                        />
                    </div>
                </div>
            )}

            {currentList.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <svg className="w-16 h-16 mx-auto text-surface-200 mb-4" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-.1-.664m-5.8 0A2.251 2.251 0 0 1 13.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
                    </svg>
                    <p className="text-surface-400 text-lg font-medium">
                        {searchQuery.trim()
                            ? '검색 결과가 없습니다'
                            : tab === 'pending' ? '대기 중인 신청이 없습니다' : '거절된 신청 내역이 없습니다'
                        }
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {currentList.map(app => (
                        <OrgAppCard
                            key={app.id}
                            app={app}
                            tab={tab}
                            actionLoading={actionLoading}
                            selectedApp={selectedApp}
                            onApprove={handleApprove}
                            onReject={handleReject}
                            onDelete={handleDelete}
                            onAiReanalyze={handleAiReanalyze}
                            onToggleImage={(id: string) => setSelectedApp(selectedApp === id ? null : id)}
                        />
                    ))}
                </div>
            )}

            {/* 반려 사유 입력 모달 */}
            <ConfirmModal
                open={rejectTarget !== null}
                type="input"
                title="신청 거절"
                message={rejectTarget ? `${rejectTarget.name} 기관의 신청을 거절합니다.\n반려 사유는 신청자에게 이메일·알림톡으로 안내됩니다.` : ''}
                inputLabel="반려 사유"
                inputPlaceholder="예: 제출한 증빙서류가 비영리 기관 요건에 맞지 않습니다."
                confirmText="거절"
                confirmColor="danger"
                onConfirm={confirmReject}
                onCancel={() => setRejectTarget(null)}
            />
        </div>
    );
}
