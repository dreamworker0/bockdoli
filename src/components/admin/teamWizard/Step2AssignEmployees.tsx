/**
 * Step2AssignEmployees — 직원 배정 (미배정 직원 선택)
 * 선택 상태(selectedEmpIds)는 TeamWizard가 소유한다.
 */
import type { UnifiedMember } from '../../../hooks/useUnifiedMembers';

interface Step2AssignEmployeesProps {
    /** 미배정 직원 목록 */
    unassignedEmployees: UnifiedMember[];
    selectedEmpIds: Set<string>;
    onToggle: (empId: string) => void;
    onSetSelected: (ids: Set<string>) => void;
    onNext: () => void;
}

export default function Step2AssignEmployees({ unassignedEmployees, selectedEmpIds, onToggle, onSetSelected, onNext }: Step2AssignEmployeesProps) {
    return (
        <div className="glass-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                Step 2. 직원 배정
            </h2>
            <p className="text-sm text-surface-500 dark:text-surface-400">
                미배정 직원 중 이 팀에 배정할 직원을 선택하세요.
                {selectedEmpIds.size > 0 && (
                    <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-medium">
                        {selectedEmpIds.size}명 선택됨
                    </span>
                )}
            </p>

            {unassignedEmployees.length === 0 ? (
                <div className="text-center py-8">
                    <div className="text-4xl mb-3">👤</div>
                    <p className="text-surface-500 dark:text-surface-400 mb-3">
                        미배정 직원이 없습니다.
                    </p>
                    <p className="text-xs text-surface-400">
                        먼저 직원 관리에서 직원을 등록해주세요.
                    </p>
                </div>
            ) : (
                <>
                    {/* 미배정 직원 선택 — 칩 형태 */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-surface-500 dark:text-surface-400">
                                클릭하여 선택 ({selectedEmpIds.size}/{unassignedEmployees.length})
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    if (selectedEmpIds.size === unassignedEmployees.length) {
                                        onSetSelected(new Set());
                                    } else {
                                        onSetSelected(new Set(unassignedEmployees.map(e => e.id)));
                                    }
                                }}
                                className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                            >
                                {selectedEmpIds.size === unassignedEmployees.length ? '전체 해제' : '전체 선택'}
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {unassignedEmployees.map(emp => (
                                <button
                                    key={emp.id}
                                    type="button"
                                    onClick={() => onToggle(emp.id)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${selectedEmpIds.has(emp.id)
                                        ? 'bg-primary-500 text-white shadow-xs scale-105'
                                        : 'bg-surface-100 dark:bg-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-600'
                                        }`}
                                >
                                    <svg className={`w-3.5 h-3.5 shrink-0 ${selectedEmpIds.has(emp.id) ? '' : 'invisible'}`} fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                                    </svg>
                                    {emp.name}
                                </button>
                            ))}
                        </div>
                    </div>
                </>
            )}

            <button
                onClick={onNext}
                disabled={selectedEmpIds.size === 0}
                className="btn-primary w-full"
            >
                {selectedEmpIds.size}명 배정 → 다음
            </button>
        </div>
    );
}
