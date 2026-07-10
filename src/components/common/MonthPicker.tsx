import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

interface MonthPickerProps {
    year: number;
    month: number;
    onChange: (year: number, month: number) => void;
}

const MONTHS = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'];

export default function MonthPicker({ year, month, onChange }: MonthPickerProps) {
    const [open, setOpen] = useState(false);
    const [pickerYear, setPickerYear] = useState(year);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popupRef = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState({ top: 0, left: 0 });

    // 위치 계산
    const updatePos = useCallback(() => {
        if (!triggerRef.current) return;
        const rect = triggerRef.current.getBoundingClientRect();
        setPos({ top: rect.bottom + 6, left: rect.left });
    }, []);

    // 외부 클릭 시 닫기
    useEffect(() => {
        if (!open) return;
        const handleClick = (e: MouseEvent) => {
            if (popupRef.current && !popupRef.current.contains(e.target as Node) &&
                triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const handleScroll = () => updatePos();
        document.addEventListener('mousedown', handleClick);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('mousedown', handleClick);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [open, updatePos]);

    // 팝업 열 때 현재 년도로 초기화 & 위치 계산
    useEffect(() => {
        if (open) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- sync from prop
            setPickerYear(year);
            updatePos();
        }
    }, [open, year, updatePos]);

    const goPrev = () => {
        if (month === 1) onChange(year - 1, 12);
        else onChange(year, month - 1);
    };

    const goNext = () => {
        if (month === 12) onChange(year + 1, 1);
        else onChange(year, month + 1);
    };

    const selectMonth = (m: number) => {
        onChange(pickerYear, m);
        setOpen(false);
    };

    return (
        <div>
            <div className="flex items-center gap-0.5">
                <button
                    type="button"
                    onClick={goPrev}
                    className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 dark:text-surface-400 transition-colors"
                    aria-label="이전 달"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                </button>
                <button
                    ref={triggerRef}
                    type="button"
                    onClick={() => setOpen(!open)}
                    className="text-base font-semibold text-surface-800 dark:text-surface-100 hover:text-primary-600 dark:hover:text-primary-400 transition-colors px-1 tabular-nums whitespace-nowrap"
                >
                    {year}년 {month}월
                </button>
                <button
                    type="button"
                    onClick={goNext}
                    className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 dark:text-surface-400 transition-colors"
                    aria-label="다음 달"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                </button>
            </div>

            {/* 년월 팝업 (Portal) */}
            {open && createPortal(
                <div
                    ref={popupRef}
                    className="fixed z-[9999] bg-white dark:bg-surface-800 rounded-xl shadow-xl border border-surface-200 dark:border-surface-700 p-3 w-64 animate-fade-in"
                    style={{ top: pos.top, left: pos.left }}
                >
                    {/* 년도 네비게이터 */}
                    <div className="flex items-center justify-between mb-3">
                        <button
                            type="button"
                            onClick={() => setPickerYear(y => y - 1)}
                            className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 dark:text-surface-400 transition-colors"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                            </svg>
                        </button>
                        <span className="text-sm font-bold text-surface-800 dark:text-surface-100 tabular-nums">{pickerYear}년</span>
                        <button
                            type="button"
                            onClick={() => setPickerYear(y => y + 1)}
                            className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-500 dark:text-surface-400 transition-colors"
                        >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                            </svg>
                        </button>
                    </div>

                    {/* 12개월 그리드 */}
                    <div className="grid grid-cols-4 gap-1.5">
                        {MONTHS.map((label, i) => {
                            const m = i + 1;
                            const isSelected = pickerYear === year && m === month;
                            return (
                                <button
                                    key={m}
                                    type="button"
                                    onClick={() => selectMonth(m)}
                                    className={`py-2 rounded-lg text-sm font-medium transition-colors ${isSelected
                                        ? 'bg-primary-600 text-white'
                                        : 'text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-700'
                                        }`}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                </div>,
                document.body,
            )}
        </div>
    );
}
