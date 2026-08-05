/**
 * useEmployeeManager — 직원 관리 상태 + CRUD 로직
 * EmployeeManager에서 추출된 커스텀 훅
 */
import { useState, useEffect } from 'react';
import { useAuth } from './useAuth';
import { useToast } from './useToast';
import { useConfirm } from './useConfirm';
import { getOrganizationMembers, getOrganization, regenerateInviteCode, updateUser } from '../lib/firestore';
import { collection, addDoc, doc, deleteDoc as firestoreDeleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebaseDb';
import type { Organization, UserRole } from '../types';

/** 기관 소속 사용자 (users 컬렉션 문서) */
interface OrgMember {
    id: string;
    name?: string;
    email?: string;
    role?: UserRole;
    [key: string]: unknown;
}

export default function useEmployeeManager() {
    const { userData } = useAuth();
    const { showToast } = useToast();
    const { confirm } = useConfirm();
    const [employees, setEmployees] = useState<OrgMember[]>([]);
    const [organization, setOrganization] = useState<Organization | null>(null);
    // 로딩은 "로드를 마친 orgId"와 현재 orgId 비교로 파생 — effect에서 동기 setState를
    // 하지 않는다. orgId가 없으면 기존과 동일하게 로딩 상태를 유지한다.
    // 핸들러의 await fetchData()는 그대로 둔다(완료를 기다리는 로직이 있어 의미를 보존).
    const [loadedFor, setLoadedFor] = useState<string | null>(null);
    const [showAddForm, setShowAddForm] = useState(false);
    const [newEmployee, setNewEmployee] = useState({ name: '', email: '' });
    const [inviteCodeCopied, setInviteCodeCopied] = useState(false);
    const [regenerating, setRegenerating] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState({ name: '', email: '' });
    const [searchQuery, setSearchQuery] = useState('');

    const orgId = userData?.organizationId;
    const loading = !orgId || loadedFor !== orgId;

    const fetchData = async () => {
        if (!orgId) return;
        try {
            const [members, org] = await Promise.all([
                getOrganizationMembers(orgId),
                getOrganization(orgId),
            ]);
            setEmployees(
                (members as OrgMember[])
                    .filter(m => m.role !== 'superAdmin')
                    .sort((a, b) => {
                        if (a.role === 'admin' && b.role !== 'admin') return -1;
                        if (a.role !== 'admin' && b.role === 'admin') return 1;
                        return (a.name || '').localeCompare(b.name || '');
                    })
            );
            setOrganization(org as Organization | null);
        } catch (err) {
            console.error('데이터 로드 실패:', err);
        }
    };

    /* eslint-disable react-hooks/exhaustive-deps */
    useEffect(() => {
        let cancelled = false;
        (async () => {
            await fetchData();
            if (!cancelled && orgId) setLoadedFor(orgId);
        })();
        return () => { cancelled = true; };
    }, [orgId]);
    /* eslint-enable react-hooks/exhaustive-deps */

    const handleAddEmployee = async (e: { preventDefault: () => void }) => {
        e.preventDefault();
        if (!newEmployee.name.trim() || !orgId) return;
        try {
            await addDoc(collection(db, 'organizations', orgId, 'preRegistered'), {
                name: newEmployee.name.trim(),
                email: newEmployee.email.trim().toLowerCase(),
                createdAt: serverTimestamp(),
            });
            setNewEmployee({ name: '', email: '' });
            setShowAddForm(false);
            await fetchData();
        } catch (err) {
            console.error('직원 추가 실패:', err);
        }
    };

    const handleCopyInviteCode = async () => {
        if (!organization?.inviteCode) return;
        try {
            await navigator.clipboard.writeText(organization.inviteCode);
            setInviteCodeCopied(true);
            setTimeout(() => setInviteCodeCopied(false), 2000);
        } catch {
            const textArea = document.createElement('textarea');
            textArea.value = organization.inviteCode;
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            setInviteCodeCopied(true);
            setTimeout(() => setInviteCodeCopied(false), 2000);
        }
    };

    const handleRegenerateCode = async () => {
        if (!(await confirm({ title: '초대 코드 재발급', message: '초대 코드를 재발급하시겠습니까?\n기존 코드는 더 이상 사용할 수 없습니다.', confirmColor: 'warning', confirmText: '재발급' }))) return;
        if (!orgId) return;
        setRegenerating(true);
        try {
            const newCode = await regenerateInviteCode(orgId);
            setOrganization(prev => ({ ...prev, inviteCode: newCode } as Organization));
        } catch (err) {
            console.error('코드 재발급 실패:', err);
        } finally {
            setRegenerating(false);
        }
    };

    const handleEditEmployee = (emp: OrgMember) => {
        setEditingId(emp.id);
        setEditForm({ name: emp.name || '', email: emp.email || '' });
    };

    const handleSaveEdit = async (empId: string) => {
        try {
            await updateUser(empId, { name: editForm.name.trim() });
            setEditingId(null);
            await fetchData();
        } catch (err) {
            console.error('수정 실패:', err);
        }
    };

    const handleDeleteEmployee = async (emp: OrgMember) => {
        // 자기 자신 삭제 금지
        if (emp.id === userData?.uid) {
            showToast('자기 자신은 삭제할 수 없습니다.', 'warning');
            return;
        }
        if (!(await confirm({ title: '직원 삭제', message: `${emp.name || emp.email} 직원을 삭제하시겠습니까?`, confirmColor: 'danger', confirmText: '삭제' }))) return;
        try {
            await firestoreDeleteDoc(doc(db, 'users', emp.id));
            await fetchData();
        } catch (err) {
            console.error('삭제 실패:', err);
        }
    };

    const handleChangeRole = async (emp: OrgMember, newRole: UserRole) => {
        // 자기 자신 역할 변경 금지
        if (emp.id === userData?.uid) {
            showToast('자신의 역할은 변경할 수 없습니다.', 'warning');
            await fetchData(); // select 원래 값으로 복원
            return;
        }
        // 마지막 admin 강등 금지
        if (newRole === 'employee' && emp.role === 'admin') {
            const adminCount = employees.filter(e => e.role === 'admin').length;
            if (adminCount <= 1) {
                showToast('관리자는 최소 1명이 있어야 합니다.', 'warning');
                await fetchData(); // select 원래 값으로 복원
                return;
            }
        }
        try {
            await updateUser(emp.id, { role: newRole });
            await fetchData();
        } catch (err) {
            console.error('역할 변경 실패:', err);
        }
    };

    const filteredEmployees = employees.filter(emp => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return emp.name?.toLowerCase().includes(q) || emp.email?.toLowerCase().includes(q);
    });

    const admins = employees.filter(e => e.role === 'admin');
    const regularEmployees = employees.filter(e => e.role === 'employee');

    return {
        employees, organization, loading,
        showAddForm, setShowAddForm,
        newEmployee, setNewEmployee,
        inviteCodeCopied, regenerating,
        editingId, setEditingId, editForm, setEditForm,
        searchQuery, setSearchQuery,
        filteredEmployees, admins, regularEmployees,
        handleAddEmployee, handleCopyInviteCode, handleRegenerateCode,
        handleEditEmployee, handleSaveEdit, handleDeleteEmployee, handleChangeRole,
    };
}
