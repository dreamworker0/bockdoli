/**
 * EmployeeFormModal — 직원 등록/수정 모달
 * 폼 state는 EmployeeManager가 소유하고, 이 컴포넌트는 값 + 콜백만 받는다.
 */
import type { Team } from '../../types';

/** 직원 폼 값 */
export interface EmployeeFormValues {
    name: string;
    email: string;
    teamId: string;
}

interface EmployeeFormModalProps {
    /** 수정 대상 직원 id (null이면 신규 등록) */
    editId: string | null;
    form: EmployeeFormValues;
    teams: Team[];
    submitting: boolean;
    onFormChange: React.Dispatch<React.SetStateAction<EmployeeFormValues>>;
    onSubmit: (e: React.FormEvent) => void;
    onClose: () => void;
}

export default function EmployeeFormModal({ editId, form, teams, submitting, onFormChange, onSubmit, onClose }: EmployeeFormModalProps) {
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="glass-card w-full max-w-md p-6">
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-4">
                    {editId ? '직원 정보 수정' : '직원 등록'}
                </h2>
                <form onSubmit={onSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">이름</label>
                        <input
                            type="text"
                            value={form.name}
                            onChange={e => onFormChange(f => ({ ...f, name: e.target.value }))}
                            className="input-field"
                            placeholder="홍길동"
                            required
                            autoFocus
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">이메일</label>
                        <input
                            type="email"
                            value={form.email}
                            onChange={e => onFormChange(f => ({ ...f, email: e.target.value }))}
                            className="input-field"
                            placeholder="hong@example.com"
                        />
                        <p className="text-xs text-surface-400 mt-1">사용자 계정(Google 로그인) 연동에 사용됩니다.</p>
                    </div>
                    {editId && (
                        <div>
                            <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                                소속팀 <span className="text-xs text-surface-400">(선택)</span>
                            </label>
                            <select
                                value={form.teamId}
                                onChange={e => onFormChange(f => ({ ...f, teamId: e.target.value }))}
                                className="input-field"
                            >
                                <option value="">미배정</option>
                                {teams.map(t => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div className="flex gap-3 pt-2">
                        <button type="button" onClick={onClose} className="btn-secondary flex-1">취소</button>
                        <button type="submit" disabled={submitting} className="btn-primary flex-1">
                            {submitting ? '저장 중...' : editId ? '수정' : '등록'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
