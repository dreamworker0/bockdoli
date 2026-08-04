import { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import useShiftTypes from '../../hooks/useShiftTypes';
import { calcShiftTypeFields } from '../../lib/calculations';
import { LEGAL_BREAK_THRESHOLDS } from '../../lib/constants';

export default function ShiftTypeManager() {
    const { teamId } = useParams<{ teamId: string }>();
    const { userData } = useAuth();
    const navigate = useNavigate();
    const orgId = userData?.organizationId;
    const { shiftTypes, loading, addShiftType, editShiftType, removeShiftType } = useShiftTypes(orgId, teamId);

    const [showModal, setShowModal] = useState(false);
    const [editId, setEditId] = useState<string | null>(null);
    const [form, setForm] = useState({ code: '', name: '', startTime: '09:00', endTime: '18:00' });
    const [submitting, setSubmitting] = useState(false);

    // 모달 내 법정 기준 미리보기
    const preview = useMemo(() => {
        return calcShiftTypeFields(form.startTime, form.endTime);
    }, [form.startTime, form.endTime]);

    // 법정 휴게 계산 (미리보기용)
    const calcLegalBreakForSpan = (totalSpan: number) => {
        for (const t of LEGAL_BREAK_THRESHOLDS) {
            if (totalSpan >= t.minHours) return t.breakHours;
        }
        return 0;
    };
    const totalSpan = useMemo(() => {
        const s = form.startTime.split(':').map(Number);
        const e = form.endTime.split(':').map(Number);
        const start = s[0] + s[1] / 60;
        let end = e[0] + e[1] / 60;
        if (end <= start) end += 24;
        return end - start;
    }, [form.startTime, form.endTime]);
    const legalBreak = calcLegalBreakForSpan(totalSpan);

    const openAdd = () => {
        setEditId(null);
        setForm({ code: '', name: '', startTime: '09:00', endTime: '18:00' });
        setShowModal(true);
    };

    const openEdit = (st: typeof shiftTypes[0]) => {
        setEditId(st.id);
        setForm({ code: st.code, name: st.name, startTime: st.startTime, endTime: st.endTime });
        setShowModal(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        if (editId) {
            await editShiftType(editId, form);
        } else {
            await addShiftType(form);
        }
        setSubmitting(false);
        setShowModal(false);
    };

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-3">
                <button onClick={() => navigate('/admin/teams')} className="btn-icon" aria-label="뒤로 가기">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                </button>
                <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">근무종류</h1>
                <div className="flex-1" />
                <button onClick={() => navigate(`/admin/teams/${teamId}/settings`)} className="btn-secondary text-sm">설정</button>
                <button onClick={openAdd} className="btn-primary text-sm">+ 추가</button>
            </div>

            {shiftTypes.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="text-5xl mb-4">📋</div>
                    <p className="text-surface-500 dark:text-surface-400 mb-4">등록된 근무종류가 없습니다.</p>
                    <button onClick={openAdd} className="btn-primary">근무종류 추가</button>
                </div>
            ) : (
                <div className="glass-card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-surface-50 dark:bg-surface-800 text-surface-600 dark:text-surface-300 text-left">
                                    <th className="px-4 py-3 font-medium">코드</th>
                                    <th className="px-4 py-3 font-medium">명칭</th>
                                    <th className="px-4 py-3 font-medium">출근</th>
                                    <th className="px-4 py-3 font-medium">퇴근</th>
                                    <th className="px-4 py-3 font-medium">휴게</th>
                                    <th className="px-4 py-3 font-medium">실근로</th>
                                    <th className="px-4 py-3 font-medium">야간</th>
                                    <th className="px-4 py-3 font-medium">그룹</th>
                                    <th className="px-4 py-3 font-medium w-20"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-surface-100 dark:divide-surface-700">
                                {shiftTypes.map(st => (
                                    <tr key={st.id} className="hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors">
                                        <td className="px-4 py-3">
                                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-bold text-sm">
                                                {st.code}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-surface-900 dark:text-surface-100 font-medium">{st.name}</td>
                                        <td className="px-4 py-3 text-surface-600 dark:text-surface-400">{st.startTime}</td>
                                        <td className="px-4 py-3 text-surface-600 dark:text-surface-400">{st.endTime}</td>
                                        <td className="px-4 py-3 text-surface-600 dark:text-surface-400">
                                            {(() => {
                                                const span = (() => {
                                                    const s = st.startTime.split(':').map(Number);
                                                    const e = st.endTime.split(':').map(Number);
                                                    const start = s[0] + s[1] / 60;
                                                    let end = e[0] + e[1] / 60;
                                                    if (end <= start) end += 24;
                                                    return end - start;
                                                })();
                                                const legal = calcLegalBreakForSpan(span);
                                                const isBelow = st.breakHours < legal;
                                                return (
                                                    <span className={isBelow ? 'text-red-600 dark:text-red-400 font-semibold' : ''}>
                                                        {st.breakHours}h
                                                        {isBelow && <span title={`법정 기준 ${legal}h 이상 필요`}> ⚠️</span>}
                                                    </span>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-4 py-3 font-medium text-surface-900 dark:text-surface-100">{st.actualWorkHours}h</td>
                                        <td className="px-4 py-3">
                                            {st.nightHours > 0 ? (
                                                <span className="text-amber-600 dark:text-amber-400 font-medium">{st.nightHours}h</span>
                                            ) : (
                                                <span className="text-surface-400">0h</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className={`text-xs px-2 py-0.5 rounded-full ${st.group === '야간포함' ? 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300' : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'}`}>
                                                {st.group}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="flex gap-1">
                                                <button onClick={() => openEdit(st)} className="btn-icon text-surface-400 hover:text-primary-600" title="수정">
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
                                                    </svg>
                                                </button>
                                                <button onClick={() => removeShiftType(st.id, st.code)} className="btn-icon text-surface-400 hover:text-red-600" title="삭제">
                                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                                                    </svg>
                                                </button>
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
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
                    <div className="glass-card w-full max-w-md p-6">
                        <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-4">
                            {editId ? '근무종류 수정' : '근무종류 추가'}
                        </h2>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">코드</label>
                                    <input
                                        type="text"
                                        value={form.code}
                                        onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                                        className="input-field"
                                        placeholder="주"
                                        maxLength={2}
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">명칭</label>
                                    <input
                                        type="text"
                                        value={form.name}
                                        onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                        className="input-field"
                                        placeholder="주간근무"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">출근 시각</label>
                                    <input
                                        type="time"
                                        value={form.startTime}
                                        onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))}
                                        className="input-field"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">퇴근 시각</label>
                                    <input
                                        type="time"
                                        value={form.endTime}
                                        onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))}
                                        className="input-field"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="rounded-lg bg-surface-50 dark:bg-surface-800 p-3 space-y-1">
                                <p className="text-xs font-medium text-surface-600 dark:text-surface-300">📊 자동 계산 미리보기</p>
                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <span className="text-surface-500 dark:text-surface-400">총 근무시간:</span>
                                    <span className="text-surface-900 dark:text-surface-100 font-medium">{totalSpan.toFixed(1)}h</span>
                                    <span className="text-surface-500 dark:text-surface-400">법정 휴게시간:</span>
                                    <span className="text-surface-900 dark:text-surface-100 font-medium">{legalBreak}h</span>
                                    <span className="text-surface-500 dark:text-surface-400">실근로시간:</span>
                                    <span className="text-surface-900 dark:text-surface-100 font-medium">{preview.actualWorkHours}h</span>
                                    <span className="text-surface-500 dark:text-surface-400">야간시간:</span>
                                    <span className={`font-medium ${preview.nightHours > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-surface-900 dark:text-surface-100'}`}>{preview.nightHours}h</span>
                                    <span className="text-surface-500 dark:text-surface-400">그룹:</span>
                                    <span className="text-surface-900 dark:text-surface-100 font-medium">{preview.group}</span>
                                </div>
                                {preview.breakHours < legalBreak && (
                                    <div className="mt-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-sm p-2">
                                        ⚠️ 법정 휴게시간 기준 미달 ({preview.breakHours}h &lt; {legalBreak}h)
                                    </div>
                                )}
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary flex-1">취소</button>
                                <button type="submit" disabled={submitting} className="btn-primary flex-1">
                                    {submitting ? '저장 중...' : editId ? '수정' : '추가'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
