/**
 * CycleGenerateDialog.tsx
 * 주기(LCM cycle) 단위 근무표 생성 다이얼로그
 */
import { useState, useMemo } from 'react';
import { analyzePatternCycle } from '../../lib/patternCycleAnalysis';
import { formatDateISO } from '../../lib/dateUtils';
import type { Pattern, Employee, ShiftType } from '../../types';

interface Props {
    open: boolean;
    onClose: () => void;
    onGenerate: (startDate: string, cycleCount: number) => Promise<void>;
    pattern: Pattern | null;
    employees: Employee[];
    shiftTypes: ShiftType[];
    loading?: boolean;
    lastRosterEndDate?: string;
}

export default function CycleGenerateDialog({
    open, onClose, onGenerate, pattern, employees, shiftTypes, loading, lastRosterEndDate,
}: Props) {
    // 기본 시작일: 마지막 근무표 다음날 > 패턴 시작일 > 오늘
    const defaultStart = lastRosterEndDate || pattern?.startDate || new Date().toISOString().slice(0, 10);
    const [startDate, setStartDate] = useState(defaultStart);
    const [cycleCount, setCycleCount] = useState(1);

    // lastRosterEndDate가 비동기로 로드되면 시작일 업데이트.
    // effect에서 setState하면 캐스케이드 렌더가 되므로, React가 권장하는
    // "이전 prop 값을 state로 들고 렌더 중 조정" 패턴을 쓴다.
    const [prevEndDate, setPrevEndDate] = useState(lastRosterEndDate);
    if (lastRosterEndDate && lastRosterEndDate !== prevEndDate) {
        setPrevEndDate(lastRosterEndDate);
        setStartDate(lastRosterEndDate);
    }

    // 주기 분석
    const cycleInfo = useMemo(() => {
        if (!pattern || employees.length === 0 || shiftTypes.length === 0) return null;
        return analyzePatternCycle(pattern, employees, shiftTypes);
    }, [pattern, employees, shiftTypes]);

    const cycleLengthDays = cycleInfo?.cycleLengthDays || 0;
    const totalDays = cycleLengthDays * cycleCount;

    // 종료일 계산
    const endDate = useMemo(() => {
        if (!startDate || totalDays <= 0) return '';
        const [y, m, d] = startDate.split('-').map(Number);
        const end = new Date(y, m - 1, d + totalDays - 1);
        return formatDateISO(end);
    }, [startDate, totalDays]);

    // 생성될 월 목록
    const affectedMonths = useMemo(() => {
        if (!startDate || totalDays <= 0) return [];
        const [y, m, d] = startDate.split('-').map(Number);
        const start = new Date(y, m - 1, d);
        const months = new Set<string>();

        for (let i = 0; i < totalDays; i++) {
            const date = new Date(start.getTime());
            date.setDate(start.getDate() + i);
            months.add(`${date.getFullYear()}년 ${date.getMonth() + 1}월`);
        }
        return Array.from(months);
    }, [startDate, totalDays]);

    const handleGenerate = async () => {
        try {
            await onGenerate(startDate, cycleCount);
        } finally {
            // 성공·실패와 무관하게 닫기 — 결과는 토스트로 안내됨
            onClose();
        }
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
            <div className="glass-card p-6 w-[420px] max-w-[95vw] max-h-[90vh] overflow-y-auto space-y-5" onClick={e => e.stopPropagation()}>
                <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100 flex items-center gap-2">
                    🔄 주기 단위 근무표 생성
                </h2>

                {!pattern ? (
                    <p className="text-sm text-surface-500">등록된 패턴이 없습니다. 먼저 패턴을 생성하세요.</p>
                ) : !cycleInfo ? (
                    <p className="text-sm text-surface-500">주기를 계산할 수 없습니다. 패턴과 직원을 확인하세요.</p>
                ) : (
                    <>
                        {/* 주기 정보 요약 */}
                        <div className="bg-surface-100 dark:bg-surface-800 rounded-lg p-3 text-sm space-y-1">
                            <div className="flex justify-between">
                                <span className="text-surface-500">패턴 주기</span>
                                <span className="font-medium text-surface-900 dark:text-surface-100">
                                    {cycleLengthDays}일 ({(cycleLengthDays / 7).toFixed(1)}주)
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-surface-500">직원 수</span>
                                <span className="font-medium">{employees.length}명</span>
                            </div>
                            {cycleInfo.isUniform && (
                                <div className="flex justify-between">
                                    <span className="text-surface-500">주당 평균</span>
                                    <span className="font-medium">{cycleInfo.weeklyAvgHours}h</span>
                                </div>
                            )}
                            {/* 패턴 상세 보기 링크 */}
                            <div className="pt-1.5 border-t border-surface-200 dark:border-surface-700 mt-1.5">
                                <a
                                    href={`/admin/teams/${pattern.teamId}/patterns`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-xs text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 hover:underline transition-colors"
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                                    </svg>
                                    패턴 상세 보기
                                </a>
                            </div>
                        </div>

                        {/* 시작일 */}
                        <div>
                            <label className="block text-sm font-medium text-surface-600 dark:text-surface-300 mb-1">
                                시작일
                            </label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={e => setStartDate(e.target.value)}
                                className="input-field w-full"
                            />
                        </div>

                        {/* 주기 횟수 */}
                        <div>
                            <label className="block text-sm font-medium text-surface-600 dark:text-surface-300 mb-1">
                                반복 횟수
                            </label>
                            <div className="flex items-center gap-3">
                                <input
                                    type="range"
                                    min={1}
                                    max={12}
                                    value={cycleCount}
                                    onChange={e => setCycleCount(Number(e.target.value))}
                                    className="flex-1"
                                />
                                <span className="text-lg font-bold text-primary-600 dark:text-primary-400 min-w-[3ch] text-center">
                                    {cycleCount}
                                </span>
                            </div>
                        </div>

                        {/* 미리보기 */}
                        <div className="bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 rounded-lg p-3 text-sm space-y-2">
                            <div className="flex justify-between">
                                <span className="text-primary-700 dark:text-primary-300">총 일수</span>
                                <span className="font-bold text-primary-900 dark:text-primary-100">
                                    {totalDays}일 ({cycleLengthDays}일 × {cycleCount})
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-primary-700 dark:text-primary-300">기간</span>
                                <span className="font-medium text-primary-900 dark:text-primary-100">
                                    {startDate} ~ {endDate}
                                </span>
                            </div>
                            <div className="pt-1">
                                <span className="text-xs text-primary-600 dark:text-primary-400">생성 월:</span>
                                <div className="flex flex-wrap gap-1 mt-1">
                                    {affectedMonths.map(m => (
                                        <span key={m} className="inline-flex px-2 py-0.5 bg-primary-200 dark:bg-primary-800 text-primary-800 dark:text-primary-200 rounded-sm text-xs font-medium">
                                            {m}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* 경고 */}
                        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-2 text-xs text-amber-700 dark:text-amber-300">
                            ⚠️ 해당 월에 기존 근무표가 있으면 덮어씌워집니다.
                        </div>
                    </>
                )}

                {/* 버튼 */}
                <div className="flex gap-2 justify-end">
                    <button onClick={onClose} className="btn-secondary text-sm">
                        취소
                    </button>
                    <button
                        onClick={handleGenerate}
                        disabled={!cycleInfo || loading || totalDays <= 0}
                        className="btn-primary text-sm flex items-center gap-1"
                    >
                        {loading ? (
                            <><div className="w-4 h-4 spinner" /> 생성 중...</>
                        ) : (
                            <>🔄 {cycleCount}주기 생성</>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
