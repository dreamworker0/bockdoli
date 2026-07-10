import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import useEmployeeIdentity from '../../hooks/useEmployeeIdentity';
import useRequests from '../../hooks/useRequests';
import { updateRequest } from '../../lib/firestore/requests';
import { getRoster, getShiftTypes } from '../../lib/firestore';
import { useToast } from '../../hooks/useToast';
import { buildShiftMap } from '../../lib/settlementCalc';
import { CODE_OFF, CODE_PAID_LEAVE } from '../../lib/constants';
import type { MonthlyRoster, ShiftType } from '../../types';

/** 'HH:mm' → 분 단위 숫자로 변환. 24시 이후는 +1440 */
function timeToMinutes(t: string): number {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
}

/** 분 단위 → 'HH:mm' 문자열 */
function minutesToTime(mins: number): string {
    const adjusted = ((mins % 1440) + 1440) % 1440;
    const hh = String(Math.floor(adjusted / 60)).padStart(2, '0');
    const mm = String(adjusted % 60).padStart(2, '0');
    return `${hh}:${mm}`;
}

export default function OvertimeRequestForm() {
    const { orgId, teamId, employeeId } = useEmployeeIdentity();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { showToast } = useToast();

    const { submitRequest } = useRequests(orgId, { employeeId });

    const editId = searchParams.get('edit');
    const isEditMode = !!editId;

    const today = new Date().toISOString().slice(0, 10);
    const [date, setDate] = useState(searchParams.get('date') || today);
    const _isPastDate = date < today;
    const [hours, setHours] = useState(Number(searchParams.get('hours')) || 1);
    const [reason, setReason] = useState(searchParams.get('reason') || '');
    const [overtimePosition, setOvertimePosition] = useState<'before' | 'after'>(
        (searchParams.get('position') as 'before' | 'after') || 'after'
    );
    const [submitting, setSubmitting] = useState(false);

    // 근무표 & 근무종류 로드
    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
    const [rosterLoading, setRosterLoading] = useState(false);

    const dateYear = Number(date.slice(0, 4));
    const dateMonth = Number(date.slice(5, 7));
    const dateDay = Number(date.slice(8, 10));

    // 날짜 변경 시 근무표 & 근무종류 가져오기
    useEffect(() => {
        if (!orgId || !teamId || !dateYear || !dateMonth) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loading before async
        setRosterLoading(true);
        Promise.all([
            getRoster(orgId, teamId, dateYear, dateMonth),
            getShiftTypes(orgId, teamId),
        ]).then(([r, st]) => {
            setRoster(r);
            setShiftTypes(st);
        }).catch(console.error)
            .finally(() => setRosterLoading(false));
    }, [orgId, teamId, dateYear, dateMonth]);

    // 해당 날짜의 근무 코드 & ShiftType 조회
    const shiftMap = useMemo(() => buildShiftMap(shiftTypes), [shiftTypes]);

    const dayShiftInfo = useMemo(() => {
        if (!roster || !employeeId || !dateDay) return null;
        const myData = roster.employees.find(e => e.employeeId === employeeId);
        if (!myData) return null;
        const cell = myData.days[dateDay - 1];
        if (!cell?.code) return null;

        const code = cell.code;
        const isOff = code === CODE_OFF || code === CODE_PAID_LEAVE;
        const shift = shiftMap[code] || null;

        return { code, shift, isOff };
    }, [roster, employeeId, dateDay, shiftMap]);

    // 실시간 시간 미리보기 계산
    const timePreview = useMemo(() => {
        if (!dayShiftInfo?.shift || dayShiftInfo.isOff) return null;
        const { shift } = dayShiftInfo;

        const startMins = timeToMinutes(shift.startTime);
        let endMins = timeToMinutes(shift.endTime);

        // 야간근무 등 endTime < startTime이면 다음날로
        if (endMins <= startMins) endMins += 1440;

        const overtimeMins = hours * 60;

        let newStart = startMins;
        let newEnd = endMins;

        if (overtimePosition === 'before') {
            newStart = startMins - overtimeMins;
        } else {
            newEnd = endMins + overtimeMins;
        }

        return {
            originalStart: minutesToTime(startMins),
            originalEnd: minutesToTime(endMins),
            newStart: minutesToTime(newStart),
            newEnd: minutesToTime(newEnd),
            isNextDay: newEnd > 1440 || newStart < 0,
        };
    }, [dayShiftInfo, hours, overtimePosition]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!employeeId || !teamId || !reason.trim()) return;
        setSubmitting(true);

        if (isEditMode && orgId && editId) {
            try {
                await updateRequest(orgId, editId, { date, hours, reason: reason.trim(), overtimePosition });
                showToast('요청이 수정되었습니다.', 'success');
                navigate(-1);
            } catch (err) {
                console.error('수정 실패:', err);
                showToast('수정에 실패했습니다.', 'error');
            }
        } else {
            const id = await submitRequest({
                type: 'overtime',
                employeeId,
                teamId,
                date,
                hours,
                overtimePosition,
                reason: reason.trim(),
            });
            if (id) navigate(-1);
        }

        setSubmitting(false);
    };

    return (
        <div className="max-w-md mx-auto space-y-4">
            <div className="flex items-center gap-3">
                <button onClick={() => navigate(-1)} className="btn-icon" aria-label="뒤로 가기">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                </button>
                <h1 className="text-xl font-bold text-surface-900 dark:text-surface-100">
                    {isEditMode ? '연장근로 수정' : '연장근로 신청'}
                </h1>
            </div>

            <form onSubmit={handleSubmit} className="glass-card p-5 space-y-4">
                <div>
                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">날짜</label>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            disabled={date <= today}
                            onClick={() => {
                                const d = new Date(date);
                                d.setDate(d.getDate() - 1);
                                if (d.toISOString().slice(0, 10) >= today) setDate(d.toISOString().slice(0, 10));
                            }}
                            className="btn-icon flex-shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                            </svg>
                        </button>
                        <input type="date" value={date} min={today} onChange={e => setDate(e.target.value)} className="input-field flex-1" required />
                        <button
                            type="button"
                            onClick={() => {
                                const d = new Date(date);
                                d.setDate(d.getDate() + 1);
                                setDate(d.toISOString().slice(0, 10));
                            }}
                            className="btn-icon flex-shrink-0"
                        >
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                            </svg>
                        </button>
                    </div>
                </div>

                {/* 해당 날짜 근무 정보 */}
                {rosterLoading ? (
                    <div className="flex items-center gap-2 text-sm text-surface-500">
                        <div className="w-4 h-4 spinner" />
                        <span>근무 정보 로딩 중...</span>
                    </div>
                ) : dayShiftInfo ? (
                    <div className={`rounded-xl p-3 text-sm ${dayShiftInfo.isOff
                        ? 'bg-amber-500/10 dark:bg-amber-400/10 border border-amber-500/20'
                        : 'bg-primary-500/10 dark:bg-primary-400/10 border border-primary-500/20'
                        }`}>
                        {dayShiftInfo.isOff ? (
                            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                                <span className="text-lg">💤</span>
                                <span>이 날은 <strong>{dayShiftInfo.code === CODE_PAID_LEAVE ? '유급휴가' : '비번'}</strong>입니다.</span>
                            </div>
                        ) : dayShiftInfo.shift ? (
                            <div className="space-y-1">
                                <div className="flex items-center gap-2 text-primary-700 dark:text-primary-300">
                                    <span className="text-lg">📋</span>
                                    <span>
                                        <strong>{dayShiftInfo.shift.name}</strong>
                                        <span className="ml-1.5 text-xs opacity-70">({dayShiftInfo.code})</span>
                                    </span>
                                </div>
                                <div className="text-primary-600 dark:text-primary-400 pl-7">
                                    {dayShiftInfo.shift.startTime} ~ {dayShiftInfo.shift.endTime}
                                    <span className="ml-2 opacity-70">({dayShiftInfo.shift.actualWorkHours}시간)</span>
                                </div>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2 text-surface-600 dark:text-surface-400">
                                <span className="text-lg">📋</span>
                                <span>근무코드: <strong>{dayShiftInfo.code}</strong></span>
                            </div>
                        )}
                    </div>
                ) : roster && (
                    <div className="rounded-xl p-3 text-sm bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700">
                        <span className="text-surface-500">이 날의 근무 정보를 찾을 수 없습니다.</span>
                    </div>
                )}

                <div>
                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">연장시간</label>
                    <div className="flex items-center gap-2">
                        <input
                            type="number"
                            min={1} max={12} step={1}
                            value={hours}
                            onChange={e => setHours(Number(e.target.value))}
                            className="input-field w-24"
                            required
                        />
                        <span className="text-sm text-surface-500 dark:text-surface-400">시간</span>
                    </div>
                </div>

                {/* 출근 전 / 퇴근 후 선택 */}
                {dayShiftInfo && !dayShiftInfo.isOff && (
                    <div>
                        <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">연장 위치</label>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setOvertimePosition('before')}
                                className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-medium transition-all border ${overtimePosition === 'before'
                                    ? 'bg-primary-500 text-white border-primary-500 shadow-md shadow-primary-500/25'
                                    : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-surface-700 hover:bg-surface-200 dark:hover:bg-surface-700'
                                    }`}
                            >
                                ⏰ 출근 전
                            </button>
                            <button
                                type="button"
                                onClick={() => setOvertimePosition('after')}
                                className={`flex-1 py-2.5 px-3 rounded-xl text-sm font-medium transition-all border ${overtimePosition === 'after'
                                    ? 'bg-primary-500 text-white border-primary-500 shadow-md shadow-primary-500/25'
                                    : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 border-surface-200 dark:border-surface-700 hover:bg-surface-200 dark:hover:bg-surface-700'
                                    }`}
                            >
                                🌙 퇴근 후
                            </button>
                        </div>
                    </div>
                )}

                {/* 실시간 시간 미리보기 */}
                {timePreview && (
                    <div className="rounded-xl p-4 bg-gradient-to-r from-indigo-500/10 to-purple-500/10 dark:from-indigo-400/10 dark:to-purple-400/10 border border-indigo-500/20 dark:border-indigo-400/20">
                        <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-2">📐 예상 근무 시간</div>
                        <div className="flex items-center gap-3">
                            {/* 기존 근무 */}
                            <div className="text-sm text-surface-500 dark:text-surface-400 line-through">
                                {timePreview.originalStart} ~ {timePreview.originalEnd}
                            </div>
                            <svg className="w-4 h-4 text-indigo-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                            </svg>
                            {/* 변경 후 */}
                            <div className="text-base font-bold text-indigo-700 dark:text-indigo-300">
                                {timePreview.newStart} ~ {timePreview.newEnd}
                                {timePreview.isNextDay && <span className="text-xs ml-1 opacity-70">(익일)</span>}
                            </div>
                        </div>
                    </div>
                )}

                <div>
                    <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">사유</label>
                    <textarea
                        value={reason}
                        onChange={e => setReason(e.target.value)}
                        className="input-field h-24 resize-none"
                        placeholder="연장근로가 필요한 사유를 입력하세요."
                        required
                    />
                </div>
                <button type="submit" disabled={submitting} className="btn-primary w-full">
                    {submitting ? '처리 중...' : isEditMode ? '수정하기' : '신청하기'}
                </button>
            </form>
        </div>
    );
}
