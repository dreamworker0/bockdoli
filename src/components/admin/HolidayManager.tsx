import { useState } from 'react';
import useHolidays from '../../hooks/useHolidays';

const MONTH_NAMES = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];

export default function HolidayManager() {
    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [showAddForm, setShowAddForm] = useState(false);
    const [newDate, setNewDate] = useState('');
    const [newName, setNewName] = useState('');

    const { holidays, customHolidays, loading, addCustom, removeCustom } = useHolidays(year);

    const handleAdd = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newDate || !newName.trim()) return;
        await addCustom(newDate, newName.trim());
        setNewDate('');
        setNewName('');
        setShowAddForm(false);
    };

    // 월별 그룹핑
    const byMonth = holidays.reduce<Record<number, typeof holidays>>((acc, h) => {
        const m = parseInt(h.date.split('-')[1], 10);
        (acc[m] = acc[m] || []).push(h);
        return acc;
    }, {});

    if (loading) {
        return <div className="flex items-center justify-center py-20"><div className="w-8 h-8 spinner" /></div>;
    }

    return (
        <div className="space-y-6 max-w-3xl">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">공휴일 관리</h2>
                <button onClick={() => setShowAddForm(true)} className="btn-primary text-sm">+ 커스텀 추가</button>
            </div>
            <div className="flex items-center justify-center gap-2">
                <button onClick={() => setYear(y => y - 1)} className="btn-icon" aria-label="이전 해">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" /></svg>
                </button>
                <span className="font-semibold text-surface-900 dark:text-surface-100 text-lg px-2">{year}년</span>
                <button onClick={() => setYear(y => y + 1)} className="btn-icon" aria-label="다음 해">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
                </button>
            </div>

            {/* 월별 리스트 */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {MONTH_NAMES.map((mName, i) => {
                    const m = i + 1;
                    const monthHolidays = byMonth[m] || [];
                    return (
                        <div key={m} className="glass-card p-4">
                            <h3 className="font-semibold text-surface-900 dark:text-surface-100 text-sm mb-2">{mName}</h3>
                            {monthHolidays.length === 0 ? (
                                <p className="text-xs text-surface-400">공휴일 없음</p>
                            ) : (
                                <ul className="space-y-1">
                                    {monthHolidays.map(h => {
                                        const day = parseInt(h.date.split('-')[2], 10);
                                        const isCustom = h.isCustom;
                                        const customEntry = isCustom ? customHolidays.find(c => c.date === h.date) : null;
                                        return (
                                            <li key={h.date} className="flex items-center justify-between text-xs">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-surface-500 dark:text-surface-400 w-6 text-right">{day}</span>
                                                    <span className={`${isCustom ? 'text-primary-600 dark:text-primary-400' : 'text-red-600 dark:text-red-400'}`}>
                                                        {h.name}
                                                    </span>
                                                    {isCustom && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary-50 dark:bg-primary-900/30 text-primary-600 dark:text-primary-300">
                                                            커스텀
                                                        </span>
                                                    )}
                                                </div>
                                                {customEntry && (
                                                    <button
                                                        onClick={() => removeCustom(customEntry.id, customEntry.name)}
                                                        className="text-red-400 hover:text-red-600 transition-colors"
                                                        title="삭제"
                                                    >
                                                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                                                        </svg>
                                                    </button>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* 커스텀 추가 모달 */}
            {showAddForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
                    <div className="glass-card w-full max-w-sm p-6">
                        <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 mb-4">커스텀 공휴일 추가</h2>
                        <form onSubmit={handleAdd} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">날짜</label>
                                <input
                                    type="date"
                                    value={newDate}
                                    onChange={e => setNewDate(e.target.value)}
                                    className="input-field"
                                    required
                                    autoFocus
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">명칭</label>
                                <input
                                    type="text"
                                    value={newName}
                                    onChange={e => setNewName(e.target.value)}
                                    className="input-field"
                                    placeholder="예: 기관 창립기념일"
                                    required
                                />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => setShowAddForm(false)} className="btn-secondary flex-1">취소</button>
                                <button type="submit" className="btn-primary flex-1">추가</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
