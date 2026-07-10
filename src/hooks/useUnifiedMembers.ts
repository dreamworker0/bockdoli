/**
 * useUnifiedMembers — employees(서브컬렉션) + users(가입 계정) 통합 목록 훅
 *
 * 이메일(소문자) 기준으로 두 소스를 매칭해 하나의 구성원 목록으로 합친다.
 * 1) employees 기준으로 가입 계정을 매칭 (source: 'both' | 'employee')
 * 2) 매칭되지 않고 남은 가입 계정을 뒤에 추가 (source: 'user')
 *
 * 호출처별 옵션:
 * - TeamWizard: { excludeSuperAdmin: true } — 슈퍼관리자 제외, 정렬 없음
 * - EmployeeManager: { sortByRole: true, currentUserId } — 관리자 우선 정렬 + 본인 표시
 */
import { useMemo } from 'react';
import type { Employee } from '../types';

/** 기관 소속 가입 계정 (users 컬렉션 문서) */
export interface OrgMember {
    id: string;
    name?: string;
    email?: string;
    role?: string;
    [key: string]: unknown;
}

/** 통합 구성원 항목 */
export interface UnifiedMember {
    id: string;
    name: string;
    email: string;
    teamId: string;
    active: boolean;
    role: string;
    /** 'both': 직원+가입 / 'employee': 미가입 직원 / 'user': 직원 미등록 가입 계정 */
    source: 'both' | 'employee' | 'user';
    employeeId: string | null;
    userId: string | null;
    isCurrentUser: boolean;
    /** 가입 계정만 있고 employees에 미등록 (source === 'user') */
    isUserOnly: boolean;
}

export interface UseUnifiedMembersOptions {
    /** 슈퍼관리자 계정을 목록에서 제외 */
    excludeSuperAdmin?: boolean;
    /** 관리자 → 가입 직원 → 미가입 직원 순 정렬 */
    sortByRole?: boolean;
    /** isCurrentUser 판별용 현재 사용자 id */
    currentUserId?: string;
}

export default function useUnifiedMembers(
    employees: Employee[],
    members: OrgMember[],
    options: UseUnifiedMembersOptions = {},
): UnifiedMember[] {
    const { excludeSuperAdmin = false, sortByRole = false, currentUserId } = options;

    return useMemo(() => {
        const result: UnifiedMember[] = [];
        const memberSource = excludeSuperAdmin
            ? members.filter(m => m.role !== 'superAdmin')
            : members;
        const remaining = new Map<string | undefined, OrgMember>(
            memberSource.map(m => [m.email?.toLowerCase(), m]),
        );

        // 1) employees 기준 — 가입 여부 매칭
        employees.forEach(emp => {
            const matched = emp.email ? remaining.get(emp.email.toLowerCase()) : null;
            result.push({
                id: emp.id,
                name: emp.name || matched?.name || '(이름 없음)',
                email: emp.email || matched?.email || '',
                teamId: emp.teamId || '',
                active: emp.active,
                role: matched?.role || (emp as { role?: string }).role || 'employee',
                source: matched ? 'both' : 'employee',
                employeeId: emp.id,
                userId: matched?.id || null,
                isCurrentUser: matched?.id === currentUserId,
                isUserOnly: false,
            });
            if (matched) remaining.delete(matched.email?.toLowerCase());
        });

        // 2) 남은 가입 계정 (직원 미등록)
        remaining.forEach(m => {
            result.push({
                id: m.id,
                name: m.name || '(이름 없음)',
                email: m.email || '',
                teamId: '',
                active: true,
                role: m.role || 'employee',
                source: 'user',
                employeeId: null,
                userId: m.id,
                isCurrentUser: m.id === currentUserId,
                isUserOnly: true,
            });
        });

        // 정렬: 관리자 → 가입 직원 → 미가입 직원
        if (sortByRole) {
            result.sort((a, b) => {
                if (a.role === 'admin' && b.role !== 'admin') return -1;
                if (a.role !== 'admin' && b.role === 'admin') return 1;
                const aReg = a.source !== 'employee';
                const bReg = b.source !== 'employee';
                if (aReg && !bReg) return -1;
                if (!aReg && bReg) return 1;
                return (a.name || '').localeCompare(b.name || '');
            });
        }

        return result;
    }, [employees, members, excludeSuperAdmin, sortByRole, currentUserId]);
}
