import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useEmployeeIdentity from '../../hooks/useEmployeeIdentity';
import { getRoster } from '../../lib/firestore';
import useHolidays from '../../hooks/useHolidays';
import useRequests from '../../hooks/useRequests';
import { useConfirm } from '../../hooks/useConfirm';
import { RequestCard } from './MyRequestList';
import type { MonthlyRoster } from '../../types';

const WEEK_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

export default function MySchedule() {
    const { orgId, teamId, employeeId } = useEmployeeIdentity();
    const navigate = useNavigate();

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [roster, setRoster] = useState<MonthlyRoster | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedDay, setSelectedDay] = useState<number | null>(null);

    const { requests, loading: reqLoading, removeRequest } = useRequests(orgId, { employeeId });
    const { confirm } = useConfirm();

    const { getMonthDays } = useHolidays(year);
    const holidayDays = new Set(getMonthDays(month));

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
        if (!orgId || !teamId) { setLoading(false); return; }
         
        setLoading(true);
        getRoster(orgId, teamId, year, month)
            .then(data => { setRoster(data); setSelectedDay(null); })
            .catch(err => console.error('근무표 로드 실패:', err))
            .finally(() => setLoading(false));
    }, [orgId, teamId, year, month]);

    // 본인 데이터만 추출
    const myData = roster?.employees.find(e => e.employeeId === employeeId);

    const daysInMonth = new Date(year, month, 0).getDate();
    const firstDow = new Date(year, month - 1, 1).getDay();

    const goMonth = (delta: number) => {
        let m = month + delta;
        let y = year;
        if (m < 1) { m = 12; y--; }
        if (m > 12) { m = 1; y++; }
        setYear(y);
        setMonth(m);
    };

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="space-y-4 max-w-md mx-auto">
            {/* 월 네비게이션 */}
            <div className="flex items-center justify-between">
                <button onClick={() => goMonth(-1)} className="btn-icon" aria-label="이전 달">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
                </button>
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                    {year}년 {month}월
                </h2>
                <button onClick={() => goMonth(1)} className="btn-icon" aria-label="다음 달">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                </button>
            </div>

            {!myData ? (
                <div className="glass-card p-8 text-center">
                    <div className="text-4xl mb-3">📅</div>
                    <p className="text-surface-500 dark:text-surface-400">이번 달 근무표가 없습니다.</p>
                </div>
            ) : (
                <>
                    {/* 캘린더 그리드 */}
                    <div className="glass-card p-3">
                        {/* 요일 헤더 */}
                        <div className="grid grid-cols-7 gap-1 mb-1">
                            {WEEK_LABELS.map((label, i) => (
                                <div key={i} className={`text-center text-xs font-medium py-1 ${i === 0 ? 'text-red-500' : i === 6 ? 'text-blue-500' : 'text-surface-500 dark:text-surface-400'}`}>
                                    {label}
                                </div>
                            ))}
                        </div>

                        {/* 날짜 + 근무코드 */}
                        <div className="grid grid-cols-7 gap-1">
                            {/* 빈 셀 (1일 이전) */}
                            {Array.from({ length: firstDow }, (_, i) => (
                                <div key={`empty-${i}`} />
                            ))}

                            {Array.from({ length: daysInMonth }, (_, i) => {
                                const day = i + 1;
                                const cell = myData.days[i];
                                const code = cell?.code || '';
                                const dow = new Date(year, month - 1, day).getDay();
                                const isHoliday = holidayDays.has(day) || dow === 0;
                                const isSaturday = dow === 6;
                                const isSelected = selectedDay === day;
                                const isToday = year === now.getFullYear() && month === now.getMonth() + 1 && day === now.getDate();

                                return (
                                    <button
                                        key={day}
                                        onClick={() => setSelectedDay(isSelected ? null : day)}
                                        className={`relative flex flex-col items-center py-1.5 rounded-xl text-xs transition-all ${isToday ? 'bg-primary-500/15 dark:bg-primary-400/20 ring-1 ring-primary-400/50 dark:ring-primary-400/40' : ''} ${isSelected ? 'bg-primary-100 dark:bg-primary-900/40 ring-2 ring-primary-400' : !isToday ? 'hover:bg-surface-100 dark:hover:bg-surface-800' : ''}`}
                                    >
                                        <span className={`text-[10px] leading-tight ${isToday ? 'font-bold text-primary-600 dark:text-primary-300' : isHoliday ? 'text-red-500' : isSaturday ? 'text-blue-500' : 'text-surface-500 dark:text-surface-400'}`}>
                                            {day}
                                        </span>
                                        <span className={`font-bold text-sm leading-tight mt-0.5 ${isToday ? 'text-primary-700 dark:text-primary-200' : code ? (isHoliday ? 'text-red-600 dark:text-red-400' : 'text-surface-900 dark:text-surface-100') : 'text-surface-300 dark:text-surface-600'}`}>
                                            {code || '·'}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* 선택된 날짜 상세 */}
                    {selectedDay && (
                        <div className="glass-card p-4">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="font-semibold text-surface-900 dark:text-surface-100">
                                    {month}월 {selectedDay}일 ({WEEK_LABELS[new Date(year, month - 1, selectedDay).getDay()]})
                                </h3>
                                <span className="text-2xl font-bold text-primary-600 dark:text-primary-400">
                                    {myData.days[selectedDay - 1]?.code || '-'}
                                </span>
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => navigate(`/employee/requests/overtime?date=${year}-${String(month).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`)}
                                    className="btn-secondary text-xs flex-1"
                                >
                                    연장근로 신청
                                </button>
                                <button
                                    onClick={() => navigate(`/employee/requests/shift-change?date=${year}-${String(month).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}&current=${myData.days[selectedDay - 1]?.code || ''}`)}
                                    className="btn-secondary text-xs flex-1"
                                >
                                    근무변경 요청
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* 내 요청 섹션 */}
            <div className="mt-6">
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-base font-bold text-surface-900 dark:text-surface-100">내 요청</h3>
                    <div className="flex gap-2">
                        <button onClick={() => navigate('/employee/requests/overtime')} className="btn-secondary text-xs">+ 연장근로</button>
                        <button onClick={() => navigate('/employee/requests/shift-change')} className="btn-secondary text-xs">+ 근무변경</button>
                    </div>
                </div>
                {reqLoading ? (
                    <div className="flex items-center justify-center py-8"><div className="w-6 h-6 spinner" /></div>
                ) : requests.length === 0 ? (
                    <div className="glass-card p-6 text-center">
                        <div className="text-3xl mb-2">📋</div>
                        <p className="text-surface-500 dark:text-surface-400 text-sm">제출한 요청이 없습니다.</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {requests.map(req => (
                            <RequestCard key={req.id} request={req} onDelete={async () => {
                                const ok = await confirm({ title: '요청 삭제', message: '이 요청을 삭제하시겠습니까?', confirmText: '삭제', confirmColor: 'danger' });
                                if (ok) await removeRequest(req.id);
                            }} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
