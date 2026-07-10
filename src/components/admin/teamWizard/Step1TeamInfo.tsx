/**
 * Step1TeamInfo — 팀 정보 입력 (이름, 직군)
 * state는 TeamWizard가 소유하고, 이 컴포넌트는 값 + 콜백만 받는다.
 */
import { JOB_TYPE_OPTIONS } from '../../../lib/constants';

interface Step1TeamInfoProps {
    teamName: string;
    jobType: string;
    onTeamNameChange: (value: string) => void;
    onJobTypeChange: (value: string) => void;
    onNext: () => void;
}

export default function Step1TeamInfo({ teamName, jobType, onTeamNameChange, onJobTypeChange, onNext }: Step1TeamInfoProps) {
    return (
        <div className="glass-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-surface-900 dark:text-surface-100">
                Step 1. 팀 정보 입력
            </h2>
            <div>
                <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    팀 이름
                </label>
                <input
                    type="text"
                    value={teamName}
                    onChange={e => onTeamNameChange(e.target.value)}
                    className="input-field"
                    placeholder="예: 1팀, 생활지원팀"
                    autoFocus
                />
            </div>
            <div>
                <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    직군
                </label>
                <select
                    value={jobType}
                    onChange={e => onJobTypeChange(e.target.value)}
                    className="input-field"
                >
                    {JOB_TYPE_OPTIONS.map(opt => (
                        <option key={opt} value={opt}>{opt}</option>
                    ))}
                </select>
            </div>
            <button
                onClick={onNext}
                disabled={!teamName.trim()}
                className="btn-primary w-full"
            >
                다음 →
            </button>
        </div>
    );
}
