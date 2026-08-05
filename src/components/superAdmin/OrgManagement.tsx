/**
 * OrgManagement — 기관 관리 페이지
 * 활성 기관 카드: OrgCard, 삭제된 기관 카드: DeletedOrgCard 서브 컴포넌트 사용
 */
import { useState, useEffect } from 'react';
import { getApprovedOrganizations, deleteOrganization, getDeletedOrganizations, restoreOrganization, permanentDeleteOrganization, getOrganizationMembers, updateUser, leaveOrganization, regenerateInviteCode } from '../../lib/firestore';
import { useToast } from '../../hooks/useToast';
import { useConfirm } from '../../hooks/useConfirm';
import OrgCard, { type OrgDetail } from './OrgCard';
import type { UserData, UserRole } from '../../types';

interface DeletedOrgCardProps {
    org: OrgDetail;
    isDeleting: boolean;
    onRestore: (org: OrgDetail) => void;
    onPermanentDelete: (org: OrgDetail) => void;
}

/** 삭제된 기관 카드 (인라인) */
function DeletedOrgCard({ org, isDeleting, onRestore, onPermanentDelete }: DeletedOrgCardProps) {
    return (
        <div className="glass-card p-4 border-l-4 border-red-300 dark:border-red-700">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="font-semibold text-surface-900 dark:text-surface-100">{org.name}</h3>
                    <p className="text-xs text-surface-400 mt-1">
                        삭제일: {org.deletedAt?.toDate?.()?.toLocaleDateString?.('ko-KR') || '알 수 없음'}
                    </p>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => onRestore(org)} className="btn-ghost text-sm text-emerald-600">복구</button>
                    <button onClick={() => onPermanentDelete(org)} disabled={isDeleting} className="btn-ghost text-sm text-red-500">
                        {isDeleting ? '삭제 중...' : '영구 삭제'}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default function OrgManagement() {
    const [organizations, setOrganizations] = useState<OrgDetail[]>([]);
    const [deletedOrgs, setDeletedOrgs] = useState<OrgDetail[]>([]);
    // 로딩은 요청 틱과 완료 틱 비교로 파생 — effect에서 동기 setState를 하지 않는다
    const [reloadTick, setReloadTick] = useState(0);
    const [loadedTick, setLoadedTick] = useState(-1);
    const loading = loadedTick !== reloadTick;
    const [membersMap, setMembersMap] = useState<Record<string, UserData[]>>({});
    const [expandedOrg, setExpandedOrg] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [changingRole, setChangingRole] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'active' | 'inactive' | 'deleted'>('active');
    const [deletingOrgId, setDeletingOrgId] = useState<string | null>(null);
    const [rotatingAll, setRotatingAll] = useState(false);
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    const fetchOrganizations = async () => {
        try {
            const [orgs, deleted] = await Promise.all([
                getApprovedOrganizations(),
                getDeletedOrganizations().catch((err) => {
                    console.warn('삭제된 기관 목록 로드 실패 (인덱스 빌드 중일 수 있음):', err);
                    return [];
                }),
            ]);
            setOrganizations(orgs as OrgDetail[]);
            setDeletedOrgs(deleted as OrgDetail[]);

            const mMap: Record<string, UserData[]> = {};
            await Promise.all(
                orgs.map(async (org) => {
                    const members = await getOrganizationMembers(org.id);
                    mMap[org.id] = members;
                })
            );
            setMembersMap(mMap);
        } catch (err) {
            console.error('기관 목록 로드 실패:', err);
        }
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            await fetchOrganizations();
            if (!cancelled) setLoadedTick(reloadTick);
        })();
        return () => { cancelled = true; };
    }, [reloadTick]);

    /** 목록 재조회 — 스피너를 다시 띄우며 위 effect를 재실행한다 */
    const reload = () => { setReloadTick(t => t + 1); };

    const handleDelete = async (org: OrgDetail) => {
        if (!(await confirm({ title: '기관 삭제', message: `${org.name} 기관을 삭제하시겠습니까?\n\n• 30일 내 복구 가능합니다.\n• 소속 직원은 기능 접근이 차단됩니다.`, confirmColor: 'danger', confirmText: '삭제' }))) return;
        try {
            await deleteOrganization(org.id);
            showToast('기관이 삭제되었습니다. 30일 내 복구 가능합니다.', 'success');
            reload();
        } catch (err) {
            console.error('삭제 실패:', err);
            showToast('삭제에 실패했습니다.', 'error');
        }
    };

    const handleRestore = async (org: OrgDetail) => {
        if (!(await confirm({ title: '기관 복구', message: `${org.name} 기관을 복구하시겠습니까?`, confirmText: '복구' }))) return;
        try {
            await restoreOrganization(org.id);
            showToast('기관이 복구되었습니다.', 'success');
            reload();
        } catch (err) {
            console.error('복구 실패:', err);
            showToast('복구에 실패했습니다.', 'error');
        }
    };

    const handlePermanentDelete = async (org: OrgDetail) => {
        if (!(await confirm({ title: '⚠️ 영구 삭제', message: `${org.name} 기관을 영구 삭제하시겠습니까?\n\n이 작업은 되돌릴 수 없습니다.\n소속된 모든 사용자 계정도 함께 삭제됩니다.`, confirmColor: 'danger', confirmText: '영구 삭제' }))) return;
        if (!(await confirm({ title: '최종 확인', message: '정말로 영구 삭제를 진행하시겠습니까? 마지막 확인입니다.', confirmColor: 'danger', confirmText: '확인' }))) return;
        setDeletingOrgId(org.id);
        try {
            await permanentDeleteOrganization(org.id);
            showToast('기관이 영구 삭제되었습니다.', 'success');
            reload();
        } catch (err) {
            console.error('영구 삭제 실패:', err);
            showToast('영구 삭제에 실패했습니다.', 'error');
        } finally {
            setDeletingOrgId(null);
        }
    };

    const handleRoleChange = async (member: UserData, orgId: string, newRole: UserRole) => {
        if (member.role === newRole) return;
        const roleLabel = newRole === 'admin' ? '기관관리자' : '직원';
        if (!(await confirm({ title: '역할 변경', message: `${member.name || member.email}의 역할을 "${roleLabel}"(으)로 변경하시겠습니까?`, confirmText: '변경' }))) return;

        setChangingRole(member.id);
        try {
            await updateUser(member.id, { role: newRole });
            setMembersMap(prev => ({
                ...prev,
                [orgId]: prev[orgId].map(m =>
                    m.id === member.id ? { ...m, role: newRole } : m
                )
            }));
        } catch (err) {
            console.error('역할 변경 실패:', err);
            showToast('역할 변경에 실패했습니다.', 'error');
        } finally {
            setChangingRole(null);
        }
    };

    const handleRemoveMember = async (member: UserData, orgId: string) => {
        if (!(await confirm({ title: '직원 제거', message: `${member.name || member.email || '이 사용자'}를 기관에서 제거하시겠습니까?\n\n제거된 사용자는 초대 코드를 통해 다시 가입할 수 있습니다.`, confirmColor: 'danger', confirmText: '제거' }))) return;
        try {
            await leaveOrganization(member.id);
            setMembersMap(prev => ({
                ...prev,
                [orgId]: prev[orgId].filter(m => m.id !== member.id)
            }));
            showToast('직원이 제거되었습니다.', 'success');
        } catch (err) {
            console.error('직원 제거 실패:', err);
            showToast('직원 제거에 실패했습니다.', 'error');
        }
    };

    const toggleExpand = (orgId: string) => {
        setExpandedOrg(prev => prev === orgId ? null : orgId);
    };

    // 전체 초대 코드 일괄 재발급 (구 6자리 코드 전체 교체용)
    const handleRotateAllInviteCodes = async () => {
        if (!(await confirm({
            title: '초대 코드 전체 재발급',
            message: `승인된 ${organizations.length}개 기관의 초대 코드를 모두 재발급합니다.\n기존 코드는 즉시 사용할 수 없게 되며, 각 기관 관리자에게 새 코드를 안내해야 합니다.`,
            confirmColor: 'warning',
            confirmText: '전체 재발급',
        }))) return;
        setRotatingAll(true);
        try {
            let failed = 0;
            const newCodes: Record<string, string> = {};
            for (const org of organizations) {
                try {
                    newCodes[org.id] = await regenerateInviteCode(org.id);
                } catch (err) {
                    failed += 1;
                    console.error(`초대 코드 재발급 실패 (${org.name}):`, err);
                }
            }
            // 변경된 필드는 inviteCode뿐 — 전체 리페치 대신 반환 코드로 타겟 갱신
            setOrganizations(prev => prev.map(o => (newCodes[o.id] ? { ...o, inviteCode: newCodes[o.id] } : o)));
            if (failed > 0) {
                showToast(`재발급 완료 — ${failed}개 기관은 실패했습니다. 다시 시도하세요.`, 'warning');
            } else {
                showToast('모든 기관의 초대 코드가 재발급되었습니다.', 'success');
            }
        } finally {
            setRotatingAll(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 spinner" />
            </div>
        );
    }

    // 직원(가시 멤버) 수 — OrgCard의 visibleMembers 필터와 동일하게 유지
    const memberCount = (orgId: string) =>
        (membersMap[orgId] || []).filter(m => m.name && m.name !== '-').length;

    // 활성/미활성 분류: 직원이 1명 이상 등록된 기관 = 활성, 신청·승인만 되고 직원 미등록 = 미활성
    const activeOrgs = organizations.filter(org => memberCount(org.id) > 0);
    const inactiveOrgs = organizations.filter(org => memberCount(org.id) === 0);

    // 검색 필터
    const matchesSearch = (org: OrgDetail) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            org.name?.toLowerCase().includes(q) ||
            org.uniqueNumber?.toLowerCase().includes(q) ||
            org.address?.toLowerCase().includes(q) ||
            org.applicantName?.toLowerCase().includes(q) ||
            org.applicantEmail?.toLowerCase().includes(q) ||
            org.applicantPhone?.includes(q) ||
            org.inviteCode?.toLowerCase().includes(q)
        );
    };
    const filteredActiveOrgs = activeOrgs.filter(matchesSearch);
    const filteredInactiveOrgs = inactiveOrgs.filter(matchesSearch);

    return (
        <div className="max-w-4xl mx-auto animate-fade-in">
            <div className="mb-6 flex items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">기관 관리</h1>
                    <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">승인된 기관 목록을 관리하세요</p>
                </div>
                {organizations.length > 0 && (
                    <button
                        onClick={handleRotateAllInviteCodes}
                        disabled={rotatingAll}
                        className="btn-secondary btn-sm whitespace-nowrap"
                        title="모든 기관의 초대 코드를 새 형식으로 재발급"
                    >
                        {rotatingAll ? '재발급 중...' : '초대 코드 전체 재발급'}
                    </button>
                )}
            </div>

            {/* 탭 */}
            <div className="flex gap-1 mb-4 bg-surface-100 dark:bg-surface-800 rounded-xl p-1">
                <button
                    onClick={() => setActiveTab('active')}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all
                        ${activeTab === 'active' ? 'bg-white dark:bg-surface-700 text-surface-900 dark:text-surface-100 shadow-xs' : 'text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:text-surface-300'}`}
                >
                    활성 기관 ({activeOrgs.length})
                </button>
                <button
                    onClick={() => setActiveTab('inactive')}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all
                        ${activeTab === 'inactive' ? 'bg-white dark:bg-surface-700 text-surface-900 dark:text-surface-100 shadow-xs' : 'text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:text-surface-300'}`}
                >
                    미활성 기관 ({inactiveOrgs.length})
                </button>
                <button
                    onClick={() => setActiveTab('deleted')}
                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all
                        ${activeTab === 'deleted' ? 'bg-white dark:bg-surface-700 text-red-600 dark:text-red-400 shadow-xs' : 'text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:text-surface-300'}`}
                >
                    삭제된 기관 ({deletedOrgs.length})
                </button>
            </div>

            {/* 검색 */}
            {activeTab !== 'deleted' && organizations.length > 0 && (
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
                            placeholder="기관명, 고유번호, 주소, 신청자 검색"
                        />
                    </div>
                </div>
            )}

            {/* 활성 기관 탭 (직원 1명 이상 등록됨) */}
            {activeTab === 'active' && (
                activeOrgs.length === 0 ? (
                    <div className="glass-card p-12 text-center">
                        <svg className="w-16 h-16 mx-auto text-surface-200 mb-4" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5M3.75 3v18m16.5-18v18M5.25 3h13.5M5.25 21h13.5" />
                        </svg>
                        <p className="text-surface-400 text-lg font-medium">활성 기관이 없습니다</p>
                    </div>
                ) : filteredActiveOrgs.length === 0 ? (
                    <div className="glass-card p-12 text-center">
                        <div className="text-4xl mb-3">🔍</div>
                        <p className="text-surface-400 font-medium">검색 결과가 없습니다</p>
                    </div>
                ) : (
                    <div className="grid gap-4">
                        {filteredActiveOrgs.map((org) => (
                            <OrgCard
                                key={org.id}
                                org={org}
                                members={membersMap[org.id] || []}
                                isExpanded={expandedOrg === org.id}
                                changingRole={changingRole}
                                onToggle={toggleExpand}
                                onDelete={handleDelete}
                                onRoleChange={handleRoleChange}
                                onRemoveMember={handleRemoveMember}
                            />
                        ))}
                    </div>
                )
            )}

            {/* 미활성 기관 탭 (신청·승인만 되고 직원 미등록) */}
            {activeTab === 'inactive' && (
                inactiveOrgs.length === 0 ? (
                    <div className="glass-card p-12 text-center">
                        <div className="text-4xl mb-3">✨</div>
                        <p className="text-surface-400 font-medium">미활성 기관이 없습니다</p>
                    </div>
                ) : filteredInactiveOrgs.length === 0 ? (
                    <div className="glass-card p-12 text-center">
                        <div className="text-4xl mb-3">🔍</div>
                        <p className="text-surface-400 font-medium">검색 결과가 없습니다</p>
                    </div>
                ) : (
                    <div className="grid gap-4">
                        {filteredInactiveOrgs.map((org) => (
                            <OrgCard
                                key={org.id}
                                org={org}
                                members={membersMap[org.id] || []}
                                isExpanded={expandedOrg === org.id}
                                changingRole={changingRole}
                                onToggle={toggleExpand}
                                onDelete={handleDelete}
                                onRoleChange={handleRoleChange}
                                onRemoveMember={handleRemoveMember}
                            />
                        ))}
                    </div>
                )
            )}

            {/* 삭제된 기관 탭 */}
            {activeTab === 'deleted' && (
                deletedOrgs.length === 0 ? (
                    <div className="glass-card p-12 text-center">
                        <div className="text-4xl mb-3">✨</div>
                        <p className="text-surface-400 font-medium">삭제된 기관이 없습니다</p>
                    </div>
                ) : (
                    <div className="grid gap-4">
                        {deletedOrgs.map((org) => (
                            <DeletedOrgCard
                                key={org.id}
                                org={org}
                                isDeleting={deletingOrgId === org.id}
                                onRestore={handleRestore}
                                onPermanentDelete={handlePermanentDelete}
                            />
                        ))}
                    </div>
                )
            )}
        </div>
    );
}
