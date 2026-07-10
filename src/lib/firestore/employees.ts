/**
 * Firestore — 직원 (Employees) CRUD
 * 경로: organizations/{orgId}/employees/{empId}
 *
 * 직원(Employee) ≠ 사용자(User)
 * - 직원: 근무표에 표시되는 이름 데이터 (이메일로 사용자 계정과 연결)
 * - 사용자: Firebase Auth 기반 로그인 계정
 */
import {
    doc, getDoc, setDoc, updateDoc,
    collection, query, where, getDocs,
    serverTimestamp, onSnapshot,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { Employee } from '../../types';

// ========================
// 컬렉션 참조 헬퍼
// ========================
const employeesCol = (orgId: string) => collection(db, 'organizations', orgId, 'employees');
const employeeDoc = (orgId: string, empId: string) => doc(db, 'organizations', orgId, 'employees', empId);

/** sortOrder 기준 클라이언트 사이드 정렬 (필드 누락 시 맨 뒤) */
const sortBySortOrder = (a: { sortOrder?: number }, b: { sortOrder?: number }) =>
    (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999);

// ========================
// CRUD
// ========================

/** 직원 생성 */
export const createEmployee = async (
    orgId: string,
    data: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<string> => {
    const ref = doc(employeesCol(orgId));
    await setDoc(ref, {
        ...data,
        active: data.active ?? true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return ref.id;
};

/** 직원 단건 조회 */
export const getEmployee = async (orgId: string, empId: string): Promise<Employee | null> => {
    const snap = await getDoc(employeeDoc(orgId, empId));
    return snap.exists() ? { id: snap.id, ...snap.data() } as Employee : null;
};

/** 직원 목록 조회 (활성만 또는 전체) */
export const getEmployees = async (orgId: string, activeOnly = true): Promise<Employee[]> => {
    let q;
    if (activeOnly) {
        q = query(employeesCol(orgId), where('active', '==', true));
    } else {
        q = query(employeesCol(orgId));
    }
    const snap = await getDocs(q);
    return snap.docs
        .map(d => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Employee)
        .sort(sortBySortOrder);
};

/** 팀별 직원 목록 조회 */
export const getEmployeesByTeam = async (orgId: string, teamId: string, activeOnly = true): Promise<Employee[]> => {
    let q;
    if (activeOnly) {
        q = query(employeesCol(orgId), where('teamId', '==', teamId), where('active', '==', true));
    } else {
        q = query(employeesCol(orgId), where('teamId', '==', teamId));
    }
    const snap = await getDocs(q);
    return snap.docs
        .map(d => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Employee)
        .sort(sortBySortOrder);
};

/** 직원 수정 */
export const updateEmployee = async (orgId: string, empId: string, data: Partial<Employee>): Promise<void> => {
    await updateDoc(employeeDoc(orgId, empId), {
        ...data,
        updatedAt: serverTimestamp(),
    });
};

/** 직원 비활성화 (퇴사 처리 — 과거 데이터 보존) */
export const deactivateEmployee = async (orgId: string, empId: string): Promise<void> => {
    await updateDoc(employeeDoc(orgId, empId), {
        active: false,
        updatedAt: serverTimestamp(),
    });
};

/** 직원 재활성화 */
export const reactivateEmployee = async (orgId: string, empId: string): Promise<void> => {
    await updateDoc(employeeDoc(orgId, empId), {
        active: true,
        updatedAt: serverTimestamp(),
    });
};

// ========================
// 실시간 구독
// ========================

/** 직원 목록 실시간 구독 (활성 직원만) */
export const subscribeEmployees = (
    orgId: string,
    callback: (employees: Employee[]) => void,
    activeOnly = true,
) => {
    let q;
    if (activeOnly) {
        q = query(employeesCol(orgId), where('active', '==', true));
    } else {
        q = query(employeesCol(orgId));
    }
    return onSnapshot(q, (snap) => {
        const emps = snap.docs
            .map(d => ({ id: d.id, ...d.data() }) as Employee)
            .sort(sortBySortOrder);
        callback(emps);
    }, (error) => {
        console.error('[subscribeEmployees]', error);
    });
};

/** 팀별 직원 실시간 구독 */
export const subscribeEmployeesByTeam = (
    orgId: string,
    teamId: string,
    callback: (employees: Employee[]) => void,
) => {
    const q = query(
        employeesCol(orgId),
        where('teamId', '==', teamId),
        where('active', '==', true),
    );
    return onSnapshot(q, (snap) => {
        const emps = snap.docs
            .map(d => ({ id: d.id, ...d.data() }) as Employee)
            .sort(sortBySortOrder);
        callback(emps);
    }, (error) => {
        console.error('[subscribeEmployeesByTeam]', error);
    });
};

// ========================
// 직원 ↔ 사용자 연결
// ========================

/** 이메일로 직원 ↔ 사용자 계정 연결 */
export const linkEmployeeToUser = async (
    orgId: string,
    empId: string,
    uid: string,
): Promise<void> => {
    await updateDoc(employeeDoc(orgId, empId), {
        linkedUid: uid,
        updatedAt: serverTimestamp(),
    });
};

/** 직원과 사용자 연결 해제 */
export const unlinkEmployee = async (orgId: string, empId: string): Promise<void> => {
    await updateDoc(employeeDoc(orgId, empId), {
        linkedUid: null,
        updatedAt: serverTimestamp(),
    });
};

// ========================
// 미배정 직원 (teamId === '')
// ========================

/** 미배정 직원 목록 조회 */
export const getUnassignedEmployees = async (orgId: string): Promise<Employee[]> => {
    const q = query(
        employeesCol(orgId),
        where('teamId', '==', ''),
        where('active', '==', true),
    );
    const snap = await getDocs(q);
    return snap.docs
        .map(d => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Employee)
        .sort(sortBySortOrder);
};

/** 미배정 직원 실시간 구독 */
export const subscribeUnassignedEmployees = (
    orgId: string,
    callback: (employees: Employee[]) => void,
) => {
    const q = query(
        employeesCol(orgId),
        where('teamId', '==', ''),
        where('active', '==', true),
    );
    return onSnapshot(q, (snap) => {
        const emps = snap.docs
            .map(d => ({ id: d.id, ...d.data() }) as Employee)
            .sort(sortBySortOrder);
        callback(emps);
    }, (error) => {
        console.error('[subscribeUnassignedEmployees]', error);
    });
};

/** 여러 직원을 팀에 배정 */
export const assignEmployeesToTeam = async (
    orgId: string,
    empIds: string[],
    teamId: string,
): Promise<void> => {
    for (const empId of empIds) {
        await updateDoc(employeeDoc(orgId, empId), {
            teamId,
            updatedAt: serverTimestamp(),
        });
    }
};

// ========================
// 엑셀 일괄 가져오기 헬퍼
// ========================

/** 직원 여러 명 일괄 생성 */
export const batchCreateEmployees = async (
    orgId: string,
    employees: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>[],
): Promise<string[]> => {
    const ids: string[] = [];
    for (const emp of employees) {
        const id = await createEmployee(orgId, emp);
        ids.push(id);
    }
    return ids;
};
