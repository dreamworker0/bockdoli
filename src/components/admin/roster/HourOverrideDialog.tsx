import type { Dispatch, SetStateAction } from 'react';
import type { HourOverride } from '../../../types';

interface HourOverrideDialogProps {
    empName: string;
    dayIdx: number;
    value: HourOverride;
    onChange: Dispatch<SetStateAction<HourOverride>>;
    /** roster에 hourOverrides 저장 (save 시 함께 반영) */
    onApply: () => void;
    /** 기존 override 지우기 */
    onReset: () => void;
    onClose: () => void;
}

export default function HourOverrideDialog({ empName, dayIdx, value, onChange, onApply, onReset, onClose }: HourOverrideDialogProps) {
    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
            <div className="glass-card p-5 w-80 space-y-4" onClick={e => e.stopPropagation()}>
                <h3 className="font-bold text-surface-900 dark:text-surface-100">
                    {empName} — {dayIdx + 1}일 시간 가감
                </h3>
                <div className="space-y-3">
                    <OverrideField label="실근로 (h)" value={value.actualWorkHours} onChange={v => onChange(f => ({ ...f, actualWorkHours: v }))} />
                    <OverrideField label="휴게 (h)" value={value.breakHours} onChange={v => onChange(f => ({ ...f, breakHours: v }))} />
                    <OverrideField label="야간 (h)" value={value.nightHours} onChange={v => onChange(f => ({ ...f, nightHours: v }))} />
                    <div>
                        <label className="block text-xs font-medium text-surface-500 mb-1">메모</label>
                        <input value={value.memo || ''} onChange={e => onChange(f => ({ ...f, memo: e.target.value }))} className="input-field w-full text-sm" placeholder="사유" />
                    </div>
                </div>
                <div className="flex gap-2 justify-end">
                    <button className="btn-secondary text-sm" onClick={onReset}>초기화</button>
                    <button className="btn-primary text-sm" onClick={onApply}>적용</button>
                </div>
            </div>
        </div>
    );
}

function OverrideField({ label, value, onChange }: { label: string; value?: number; onChange: (v: number | undefined) => void }) {
    return (
        <div>
            <label className="block text-xs font-medium text-surface-500 mb-1">{label}</label>
            <input
                type="number"
                step="0.5"
                min="0"
                max="24"
                value={value ?? ''}
                onChange={e => onChange(e.target.value ? Number(e.target.value) : undefined)}
                className="input-field w-full text-sm"
                placeholder="자동"
            />
        </div>
    );
}
