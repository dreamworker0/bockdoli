/**
 * StepIndicator — 팀 생성 마법사 스텝 인디케이터
 */

// ========================
// 스텝 정의 (3단계)
// ========================
const STEPS = [
    { label: '팀 정보', icon: '🏢' },
    { label: '직원 배정', icon: '👥' },
    { label: '패턴 생성', icon: '📋' },
];

interface StepIndicatorProps {
    /** 현재 스텝 (0-based) */
    step: number;
}

export default function StepIndicator({ step }: StepIndicatorProps) {
    return (
        <div className="flex items-center">
            {STEPS.map((s, i) => (
                <div key={i} className="flex items-center" style={{ flex: i < STEPS.length - 1 ? 1 : undefined }}>
                    <div className="flex flex-col items-center gap-1.5 shrink-0">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg transition-colors ${i < step ? 'bg-emerald-500 text-white' :
                            i === step ? 'bg-primary-500 text-white' :
                                'bg-surface-200 dark:bg-surface-700 text-surface-400'
                            }`}>
                            {i < step ? '✓' : s.icon}
                        </div>
                        <span className={`text-xs font-medium whitespace-nowrap ${i <= step ? 'text-surface-900 dark:text-surface-100' : 'text-surface-400'
                            }`}>
                            {s.label}
                        </span>
                    </div>
                    {i < STEPS.length - 1 && (
                        <div className={`flex-1 h-0.5 mx-3 self-start mt-5 ${i < step ? 'bg-emerald-400' : 'bg-surface-200 dark:bg-surface-700'
                            }`} />
                    )}
                </div>
            ))}
        </div>
    );
}
