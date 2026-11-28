import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { useConfirm } from '../../hooks/useConfirm';
import useTeams from '../../hooks/useTeams';
import useUnifiedMembers, { type OrgMember, type UnifiedMember } from '../../hooks/useUnifiedMembers';
import {
    subscribeEmployees,
    createEmployee,
    updateEmployee,
    deactivateEmployee,
    reactivateEmployee,
    batchCreateEmployees,
    getOrganizationMembers,
    updateUser,
    getOrganization,
    regenerateInviteCode,
} from '../../lib/firestore';
import type { Employee, Organization, UserRole } from '../../types';
import EmployeeFormModal, { type EmployeeFormValues } from './EmployeeFormModal';

export default function EmployeeManager() {
    const { userData } = useAuth();
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const { teams } = useTeams();
    const orgId = userData?.organizationId;

    const [employees, setEmployees] = useState<Employee[]>([]);
    const [loading, setLoading] = useState(true);
    const [showInactive, setShowInactive] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterTeamId, setFilterTeamId] = useState('');

    // 관리자(users 컬렉션) 상태
    const [members, setMembers] = useState<OrgMember[]>([]);
    const [organization, setOrganization] = useState<Organization | null>(null);
    const [membersLoading, setMembersLoading] = useState(true);
    const [inviteCodeCopied, setInviteCodeCopied] = useState(false);
    const [inviteLinkCopied, setInviteLinkCopied] = useState(false);
    const [regenerating, setRegenerating] = useState(false);
    const [inviteExpanded, setInviteExpanded] = useState(false);

    // 모달 상태
    const [showModal, setShowModal] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState<EmployeeFormValues>({ name: '', email: '', teamId: '' });
    const [submitting, setSubmitting] = useState(false);

    // 실시간 구독 (employees 서브컬렉션)
    useEffect(() => {
        if (!orgId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
            setEmployees([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        const unsub = subscribeEmployees(orgId, (data) => {
            setEmployees(data);
            setLoading(false);
        }, !showInactive);
        return unsub;
    }, [orgId, showInactive]);

    // 관리자 목록 조회 (users 컬렉션)
    const fetchMembers = useCallback(async () => {
        if (!orgId) { setMembers([]); setMembersLoading(false); return; }
        setMembersLoading(true);
        try {
            const [mems, org] = await Promise.all([
                getOrganizationMembers(orgId),
                getOrganization(orgId),
            ]);
            setMembers(
                mems
                    .sort((a, b) => {
                        if (a.role === 'superAdmin' && b.role !== 'superAdmin') return -1;
                        if (a.role !== 'superAdmin' && b.role === 'superAdmin') return 1;
                        if (a.role === 'admin' && b.role !== 'admin') return -1;
                        if (a.role !== 'admin' && b.role === 'admin') return 1;
                        return (a.name || '').localeCompare(b.name || '');
                    })
            );
            setOrganization(org);
        } catch (err) {
            console.error('관리자 목록 로드 실패:', err);
        } finally {
            setMembersLoading(false);
        }
    }, [orgId]);

    // eslint-disable-next-line react-hooks/set-state-in-effect -- effect 기반 데이터 로딩의 로딩 플래그 — 파생값 전환은 인증 화면 16개의 로딩 구조 재설계가 필요해 별도 작업으로 분리
    useEffect(() => { fetchMembers(); }, [fetchMembers]);

    // 역할 변경 (가입 멤버: users 컬렉션, 미가입 직원: employees 서브컬렉션)
    const handleChangeRole = async (item: UnifiedMember, newRole: UserRole) => {
        if (item.isCurrentUser) {
            showToast('자신의 역할은 변경할 수 없습니다.', 'warning');
            if (item.userId) await fetchMembers();
            return;
        }
        if (item.role === 'superAdmin') {
            showToast('슈퍼관리자의 역할은 슈퍼관리자 관리에서 변경해주세요.', 'warning');
            if (item.userId) await fetchMembers();
            return;
        }
        if (newRole === 'employee' && item.role === 'admin') {
            const adminCount = members.filter(m => m.role === 'admin').length;
            if (adminCount <= 1) {
                showToast('관리자는 최소 1명이 있어야 합니다.', 'warning');
                if (item.userId) await fetchMembers();
                return;
            }
        }
        try {
            if (item.userId) {
                // 가입된 멤버: users 컬렉션 업데이트
                await updateUser(item.userId, { role: newRole });
            }
            if (item.employeeId && orgId) {
                // employees 서브컬렉션에도 역할 저장 (미가입 직원 전용 or 동기화)
                await updateEmployee(orgId, item.employeeId, { role: newRole });
            }
            showToast(`${item.name || item.email}의 역할이 변경되었습니다.`, 'success');
            if (item.userId) await fetchMembers();
        } catch (err) {
            console.error('역할 변경 실패:', err);
            showToast('역할 변경에 실패했습니다.', 'error');
        }
    };

    // 초대 코드 복사
    const handleCopyInviteCode = async () => {
        if (!organization?.inviteCode) return;
        try {
            await navigator.clipboard.writeText(organization.inviteCode);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = organization.inviteCode;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        setInviteCodeCopied(true);
        setTimeout(() => setInviteCodeCopied(false), 2000);
    };

    // 초대 링크 복사
    const handleCopyInviteLink = async () => {
        if (!organization?.inviteCode) return;
        const link = `${window.location.origin}?code=${organization.inviteCode}`;
        try {
            await navigator.clipboard.writeText(link);
        } catch {
            const ta = document.createElement('textarea');
            ta.value = link;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        setInviteLinkCopied(true);
        setTimeout(() => setInviteLinkCopied(false), 2000);
    };

    // 초대 코드 재발급
    const handleRegenerateCode = async () => {
        if (!(await confirm({ title: '초대 코드 재발급', message: '초대 코드를 재발급하시겠습니까?\n기존 코드는 더 이상 사용할 수 없습니다.', confirmColor: 'warning', confirmText: '재발급' }))) return;
        setRegenerating(true);
        try {
            const newCode = await regenerateInviteCode(orgId!);
            setOrganization(prev => (prev ? { ...prev, inviteCode: newCode } : prev));
            showToast('초대 코드가 재발급되었습니다.', 'success');
        } catch (err) {
            console.error('코드 재발급 실패:', err);
            showToast('코드 재발급에 실패했습니다.', 'error');
        } finally {
            setRegenerating(false);
        }
    };

    // 멤버 삭제 (기관에서 내보내기)
    const handleRemoveMember = async (member: { id: string; name: string; email: string }) => {
        if (member.id === userData?.id) {
            showToast('자신은 삭제할 수 없습니다.', 'warning');
            return;
        }
        if (!(await confirm({ title: '구성원 내보내기', message: `${member.name || member.email}을(를) 기관에서 내보내시겠습니까?`, confirmColor: 'danger', confirmText: '내보내기' }))) return;
        try {
            const { deleteDoc, doc } = await import('firebase/firestore');
            const { db } = await import('../../lib/firebaseDb');
            await deleteDoc(doc(db, 'users', member.id));
            showToast(`${member.name || member.email}이(가) 기관에서 제외되었습니다.`, 'success');
            await fetchMembers();
        } catch (err) {
            console.error('멤버 삭제 실패:', err);
            showToast('멤버 삭제에 실패했습니다.', 'error');
        }
    };

    const openAdd = () => {
        setEditId(null);
        setForm({ name: '', email: '', teamId: '' });
        setShowModal(true);
    };

    const openEdit = (emp: Employee) => {
        setEditId(emp.id);
        setForm({ name: emp.name, email: emp.email, teamId: emp.teamId });
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!orgId || !form.name.trim()) return;
        setSubmitting(true);
        try {
            if (editId) {
                await updateEmployee(orgId, editId, {
                    name: form.name.trim(),
                    email: form.email.trim().toLowerCase(),
                    teamId: form.teamId,
                });
                showToast('직원 정보가 수정되었습니다.', 'success');
            } else {
                await createEmployee(orgId, {
                    name: form.name.trim(),
                    email: form.email.trim().toLowerCase(),
                    teamId: form.teamId,
                    active: true,
                    sortOrder: employees.length,
                });
                showToast('직원이 등록되었습니다.', 'success');
            }
            setShowModal(false);
        } catch (err) {
            console.error('직원 저장 실패:', err);
            showToast('직원 저장에 실패했습니다.', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeactivate = async (emp: Employee) => {
        if (!orgId) return;
        if (!(await confirm({ title: '직원 비활성화', message: `${emp.name} 직원을 비활성화(퇴사 처리)하시겠습니까?`, confirmColor: 'danger', confirmText: '비활성화' }))) return;
        try {
            await deactivateEmployee(orgId, emp.id);
            showToast(`${emp.name} 직원이 비활성화되었습니다.`, 'success');
        } catch (err) {
            console.error('비활성화 실패:', err);
            showToast('비활성화에 실패했습니다.', 'error');
        }
    };

    const handleReactivate = async (emp: Employee) => {
        if (!orgId) return;
        try {
            await reactivateEmployee(orgId, emp.id);
            showToast(`${emp.name} 직원이 재활성화되었습니다.`, 'success');
        } catch (err) {
            console.error('재활성화 실패:', err);
        }
    };

    // 엑셀 가져오기
    const handleExcelImport = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !orgId) return;
        try {
            // xlsx는 무거워서(≈140KB gzip) 가져오기 실행 시점에만 로드
            const XLSX = await import('xlsx');
            const data = await file.arrayBuffer();
            const wb = XLSX.read(data);
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json<{ 이름: string; 이메일: string; 팀: string }>(ws);

            if (rows.length === 0) {
                showToast('엑셀에서 데이터를 찾을 수 없습니다.', 'warning');
                return;
            }

            const teamMap = new Map(teams.map(t => [t.name, t.id]));
            const newEmployees = rows
                .filter(r => r.이름?.trim())
                .map((r, i) => ({
                    name: r.이름.trim(),
                    email: (r.이메일 || '').trim().toLowerCase(),
                    teamId: teamMap.get(r.팀?.trim()) || '',
                    active: true as const,
                    sortOrder: employees.length + i,
                }));

            if (newEmployees.length === 0) {
                showToast('유효한 직원 데이터가 없습니다.', 'warning');
                return;
            }

            await batchCreateEmployees(orgId, newEmployees);
            showToast(`${newEmployees.length}명의 직원이 등록되었습니다.`, 'success');
        } catch (err) {
            console.error('엑셀 가져오기 실패:', err);
            showToast('엑셀 가져오기에 실패했습니다.', 'error');
        }
        e.target.value = '';
    }, [orgId, teams, employees.length, showToast]);

    // ──────────────────────────────────────
    // 통합 목록: employees + members 이메일 매칭
    // (관리자 → 가입 직원 → 미가입 직원 순 정렬)
    // ──────────────────────────────────────
    const unifiedList = useUnifiedMembers(employees, members, {
        sortByRole: true,
        currentUserId: userData?.id,
    });

    // 필터링
    const filtered = unifiedList.filter(item => {
        if (!showInactive && item.source !== 'user' && !item.active) return false;
        if (filterTeamId === '__unassigned__' && item.teamId !== '') return false;
        else if (filterTeamId && filterTeamId !== '__unassigned__' && item.teamId !== filterTeamId) return false;
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return item.name.toLowerCase().includes(q) || item.email.toLowerCase().includes(q);
    });

    const getTeamName = (teamId: string) => teamId ? (teams.find(t => t.id === teamId)?.name || '-') : '미배정';

    if (loading || membersLoading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">직원 관리</h1>
                <div className="flex gap-2">
                    <label className="btn-secondary text-sm cursor-pointer">
                        📥 엑셀 가져오기
                        <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleExcelImport} />
                    </label>
                    <button onClick={openAdd} className="btn-primary text-sm">+ 직원 등록</button>
                </div>
            </div>

            {/* 초대 코드 */}
            {organization?.inviteCode && (
                <div className="glass-card p-5">
                    {/* 헤더 (항상 표시) — 클릭 시 접기/펼치기 */}
                    <button
                        type="button"
                        onClick={() => setInviteExpanded(v => !v)}
                        className="flex items-center justify-between w-full text-left"
                        aria-expanded={inviteExpanded}
                    >
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="text-sm font-medium text-surface-600 dark:text-surface-300 shrink-0">직원 초대</span>
                            {!inviteExpanded && (
                                <code className="text-sm font-mono font-bold tracking-widest text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30 px-2.5 py-0.5 rounded-lg truncate">
                                    {organization.inviteCode}
                                </code>
                            )}
                        </div>
                        <span className={`text-surface-400 dark:text-surface-500 transition-transform shrink-0 ${inviteExpanded ? 'rotate-180' : ''}`}>
                            ▾
                        </span>
                    </button>

                    {inviteExpanded && (
                        <>
                            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* 초대 링크 (왼쪽) */}
                                <div className="bg-surface-50 dark:bg-surface-800 rounded-lg px-3 py-3">
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                        <span className="text-xs font-medium text-surface-500 dark:text-surface-400">초대 링크</span>
                                        <button onClick={handleCopyInviteLink} className="btn-ghost text-xs shrink-0">
                                            {inviteLinkCopied ? '✅ 복사됨' : '🔗 링크 복사'}
                                        </button>
                                    </div>
                                    <code className="block text-xs text-surface-600 dark:text-surface-300 font-mono truncate">
                                        {window.location.origin}?code={organization.inviteCode}
                                    </code>
                                </div>

                                {/* 초대 코드 (오른쪽) */}
                                <div className="bg-surface-50 dark:bg-surface-800 rounded-lg px-3 py-3">
                                    <div className="flex items-center justify-between gap-2 mb-2">
                                        <span className="text-xs font-medium text-surface-500 dark:text-surface-400">초대 코드</span>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button onClick={handleCopyInviteCode} className="btn-ghost text-xs">
                                                {inviteCodeCopied ? '✅ 복사됨' : '📋 코드 복사'}
                                            </button>
                                            <button
                                                onClick={handleRegenerateCode}
                                                disabled={regenerating}
                                                className="btn-ghost text-xs text-surface-400 hover:text-red-500"
                                            >
                                                {regenerating ? '재발급 중...' : '🔄 재발급'}
                                            </button>
                                        </div>
                                    </div>
                                    <code className="block text-lg font-mono font-bold tracking-widest text-primary-600 dark:text-primary-400">
                                        {organization.inviteCode}
                                    </code>
                                </div>
                            </div>
                            <p className="text-xs text-surface-500 dark:text-surface-400 mt-3 leading-relaxed">
                                💡 이 링크 또는 초대 코드를 소속 직원에게 공유해 주세요. 직원 가입 시 자동으로 연결됩니다.
                                코드 재발급 시 기존 코드는 무효화됩니다.
                            </p>
                        </>
                    )}
                </div>
            )}

            {/* 필터 바 */}
            <div className="flex gap-3 flex-wrap">
                <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="이름 또는 이메일 검색..."
                    className="input-field w-64"
                />
                <select
                    value={filterTeamId}
                    onChange={e => setFilterTeamId(e.target.value)}
                    className="input-field w-40"
                >
                    <option value="">전체 팀</option>
                    <option value="__unassigned__">미배정</option>
                    {teams.map(t => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                </select>
                <label className="flex items-center gap-2 text-sm text-surface-600 dark:text-surface-400 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={showInactive}
                        onChange={e => setShowInactive(e.target.checked)}
                        className="rounded-sm"
                    />
                    비활성 포함
                </label>
            </div>

            {/* 통합 구성원 테이블 */}
            {filtered.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-5xl mb-4">👤</div>
                    <p className="text-surface-500 dark:text-surface-400">
                        {unifiedList.length === 0 ? '등록된 구성원이 없습니다.' : '검색 결과가 없습니다.'}
                    </p>
                </div>
            ) : (
                <div className="glass-card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300 text-left border-b border-surface-200 dark:border-surface-700">
                                    <th className="px-4 py-3 font-medium">이름</th>
                                    <th className="px-4 py-3 font-medium">이메일</th>
                                    <th className="px-4 py-3 font-medium">역할</th>
                                    <th className="px-4 py-3 font-medium">소속팀</th>
                                    <th className="px-4 py-3 font-medium">가입상태</th>
                                    <th className="px-4 py-3 font-medium w-28"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                                {filtered.map(item => (
                                    <tr
                                        key={`${item.source}-${item.id}`}
                                        className={`hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors ${!item.active && item.source !== 'user' ? 'opacity-50' : ''}`}
                                    >
                                        {/* 이름 */}
                                        <td className="px-4 py-3 font-medium text-surface-900 dark:text-surface-100">
                                            <div className="flex items-center gap-2">
                                                {item.name}
                                                {item.isCurrentUser && (
                                                    <span className="text-xs text-primary-500">(나)</span>
                                                )}
                                            </div>
                                        </td>
                                        {/* 이메일 */}
                                        <td className="px-4 py-3 text-surface-600 dark:text-surface-400">{item.email || '-'}</td>
                                        {/* 역할 */}
                                        <td className="px-4 py-3">
                                            <select
                                                value={item.role === 'superAdmin' ? 'superAdmin' : item.role}
                                                onChange={e => handleChangeRole(item, e.target.value as UserRole)}
                                                disabled={item.isCurrentUser || item.role === 'superAdmin'}
                                                className="text-xs rounded-lg border border-surface-300 dark:border-surface-600 bg-surface-50 dark:bg-surface-800 text-surface-700 dark:text-surface-300 px-2 py-1 disabled:opacity-50"
                                            >
                                                {item.role === 'superAdmin' && <option value="superAdmin">⚡ 슈퍼관리자</option>}
                                                <option value="admin">🔑 관리자</option>
                                                <option value="employee">👤 직원</option>
                                            </select>
                                        </td>
                                        {/* 소속팀 */}
                                        <td className="px-4 py-3">
                                            <span className={`text-xs px-2 py-0.5 rounded-full ${item.teamId ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300' : 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'}`}>
                                                {getTeamName(item.teamId)}
                                            </span>
                                        </td>
                                        {/* 가입상태 */}
                                        <td className="px-4 py-3">
                                            {item.source !== 'employee' ? (
                                                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                                                    ✅ 가입됨
                                                </span>
                                            ) : (
                                                <span className="text-xs px-2 py-0.5 rounded-full bg-surface-100 dark:bg-surface-700 text-surface-500 dark:text-surface-400">
                                                    ⏳ 미가입
                                                </span>
                                            )}
                                        </td>
                                        {/* 액션 */}
                                        <td className="px-4 py-3">
                                            <div className="flex gap-1">
                                                {item.employeeId && (
                                                    <>
                                                        <button
                                                            onClick={() => openEdit({ id: item.employeeId!, name: item.name, email: item.email, teamId: item.teamId } as Employee)}
                                                            className="btn-icon text-surface-400 hover:text-primary-600"
                                                            title="수정"
                                                        >
                                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
                                                            </svg>
                                                        </button>
                                                        {item.active ? (
                                                            <button
                                                                onClick={() => handleDeactivate({ id: item.employeeId!, name: item.name } as Employee)}
                                                                className="btn-icon text-surface-400 hover:text-red-600"
                                                                title="비활성화"
                                                            >
                                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636" />
                                                                </svg>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                onClick={() => handleReactivate({ id: item.employeeId!, name: item.name } as Employee)}
                                                                className="btn-icon text-surface-400 hover:text-emerald-600"
                                                                title="재활성화"
                                                            >
                                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                                                                </svg>
                                                            </button>
                                                        )}
                                                    </>
                                                )}
                                                {item.userId && !item.isCurrentUser && (
                                                    <button
                                                        onClick={() => handleRemoveMember({ id: item.userId!, name: item.name, email: item.email })}
                                                        className="btn-icon text-surface-300 hover:text-red-500"
                                                        title="내보내기"
                                                    >
                                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                                                        </svg>
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* 추가/편집 모달 */}
            {showModal && (
                <EmployeeFormModal
                    editId={editId}
                    form={form}
                    teams={teams}
                    submitting={submitting}
                    onFormChange={setForm}
                    onSubmit={handleSubmit}
                    onClose={() => setShowModal(false)}
                />
            )}
        </div>
    );
}
