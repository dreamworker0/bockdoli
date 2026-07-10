import { useState, useRef } from 'react';
import { useAuth } from '../../hooks/useAuth';
import useTeams from '../../hooks/useTeams';
import {
    getRoster, getOrgSettings, getShiftTypes, getEmployeesByTeam,
    saveRoster,
} from '../../lib/firestore';
import { useToast } from '../../hooks/useToast';
import { useConfirm } from '../../hooks/useConfirm';
import type { MonthlyRoster, OrgSettings, ShiftType, Employee } from '../../types';
import MonthPicker from '../common/MonthPicker';

interface ArchiveData {
    meta: { orgId: string; teamId: string; teamName: string; year: number; month: number; exportedAt: string; version: number };
    roster: MonthlyRoster | null;
    settings: OrgSettings | null;
    shiftTypes?: ShiftType[];
    employees?: Employee[];
}

interface BulkArchive {
    meta: { orgId: string; teams: string[]; year: number; month: number; exportedAt: string; version: number };
    data: ArchiveData[];
}

export default function DataArchive() {
    const { userData } = useAuth();
    const orgId = userData?.organizationId;
    const { teams } = useTeams();
    const { showToast } = useToast();
    const { confirm } = useConfirm();

    const [selectedTeamId, setSelectedTeamId] = useState('');
    const teamId = selectedTeamId || teams[0]?.id;

    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [exporting, setExporting] = useState(false);
    const [, setImporting] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const [preview, setPreview] = useState<ArchiveData | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    // ===== 팀 단건 내보내기 =====
    const handleExport = async () => {
        if (!orgId || !teamId) return;
        setExporting(true);
        try {
            const [roster, settings, shiftTypes, employees] = await Promise.all([
                getRoster(orgId, teamId, year, month),
                getOrgSettings(orgId),
                getShiftTypes(orgId, teamId),
                getEmployeesByTeam(orgId, teamId),
            ]);
            const teamName = teams.find(t => t.id === teamId)?.name || teamId;
            const archive: ArchiveData = {
                meta: { orgId, teamId, teamName, year, month, exportedAt: new Date().toISOString(), version: 2 },
                roster, settings, shiftTypes, employees,
            };
            downloadJson(archive, `bokdoli_${teamName}_${year}${String(month).padStart(2, '0')}.json`);
            showToast('JSON 내보내기 완료', 'success');
        } catch (e) {
            console.error(e);
            showToast('내보내기 실패', 'error');
        } finally {
            setExporting(false);
        }
    };

    // ===== 전체 팀 일괄 내보내기 =====
    const handleBulkExport = async () => {
        if (!orgId) return;
        setExporting(true);
        try {
            const all = await Promise.all(
                teams.map(async t => {
                    const [roster, settings, shiftTypes, employees] = await Promise.all([
                        getRoster(orgId, t.id, year, month),
                        getOrgSettings(orgId),
                        getShiftTypes(orgId, t.id),
                        getEmployeesByTeam(orgId, t.id),
                    ]);
                    return {
                        meta: { orgId, teamId: t.id, teamName: t.name, year, month, exportedAt: new Date().toISOString(), version: 2 },
                        roster, settings, shiftTypes, employees,
                    } as ArchiveData;
                }),
            );
            const bulk: BulkArchive = {
                meta: { orgId, teams: teams.map(t => t.name), year, month, exportedAt: new Date().toISOString(), version: 2 },
                data: all,
            };
            downloadJson(bulk, `bokdoli_전체_${year}${String(month).padStart(2, '0')}.json`);
            showToast(`${teams.length}개 팀 일괄 내보내기 완료`, 'success');
        } catch (e) {
            console.error(e);
            showToast('일괄 내보내기 실패', 'error');
        } finally {
            setExporting(false);
        }
    };

    // ===== JSON 가져오기 (미리보기) =====
    const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setImporting(true);
        setPreview(null);

        try {
            const text = await file.text();
            const parsed = JSON.parse(text);

            // 단건 or 일괄?
            if (parsed.data && Array.isArray(parsed.data)) {
                showToast(`일괄 백업 파일: ${parsed.data.length}개 팀 (일괄 복원은 단건 파일로 해주세요)`, 'info');
                return;
            }

            if (!parsed.meta || !parsed.roster) {
                showToast('유효하지 않은 파일 형식입니다.', 'error');
                return;
            }

            setPreview(parsed as ArchiveData);
        } catch {
            showToast('JSON 파싱 실패', 'error');
        } finally {
            setImporting(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    // ===== Firestore 복원 =====
    const handleRestore = async () => {
        if (!orgId || !preview?.roster) return;
        const m = preview.meta;
        if (!(await confirm({ title: '근무표 복원', message: `${m.teamName}의 ${m.year}년 ${m.month}월 근무표를 복원하시겠습니까?\n\n⚠️ 현재 근무표가 덮어씌워집니다.`, confirmColor: 'warning', confirmText: '복원' }))) return;

        setRestoring(true);
        try {
            await saveRoster(orgId, m.teamId, preview.roster);
            showToast(`${m.teamName} ${m.year}/${m.month} 근무표 복원 완료`, 'success');
            setPreview(null);
        } catch (e) {
            console.error(e);
            showToast('복원 실패', 'error');
        } finally {
            setRestoring(false);
        }
    };

    return (
        <div className="space-y-5">
            <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100">데이터 백업</h1>

            <div className="glass-card p-6 space-y-6">
                {/* 필터 */}
                <div className="flex flex-wrap items-end gap-4">
                    <div>
                        <label className="block text-xs font-medium text-surface-500 mb-1">팀</label>
                        <select value={teamId} onChange={e => setSelectedTeamId(e.target.value)} className="input-field w-36 text-sm">
                            {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </div>
                    <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m); }} />
                </div>

                {/* 내보내기 */}
                <div className="space-y-2">
                    <p className="text-xs font-medium text-surface-500">내보내기</p>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <button onClick={handleExport} disabled={exporting} className="btn-primary text-sm flex items-center gap-2">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" /></svg>
                            {exporting ? '내보내는 중...' : '선택 팀 내보내기'}
                        </button>
                        {teams.length > 1 && (
                            <button onClick={handleBulkExport} disabled={exporting} className="btn-secondary text-sm flex items-center gap-2">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" /></svg>
                                전체 팀 일괄 내보내기
                            </button>
                        )}
                    </div>
                </div>

                <hr className="border-surface-200 dark:border-surface-700" />

                {/* 가져오기 */}
                <div className="space-y-2">
                    <p className="text-xs font-medium text-surface-500">가져오기 & 복원</p>
                    <label className="btn-secondary text-sm flex items-center gap-2 cursor-pointer w-fit">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" /></svg>
                        JSON 파일 선택
                        <input ref={fileRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
                    </label>
                </div>

                {/* 미리보기 + 복원 */}
                {preview && (
                    <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-4 space-y-3 border border-surface-200 dark:border-surface-700">
                        <p className="text-sm font-semibold text-surface-700 dark:text-surface-200">📋 파일 미리보기</p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <InfoChip label="팀" value={preview.meta.teamName} />
                            <InfoChip label="기간" value={`${preview.meta.year}년 ${preview.meta.month}월`} />
                            <InfoChip label="직원" value={`${preview.roster?.employees?.length || 0}명`} />
                            <InfoChip label="내보낸 시간" value={new Date(preview.meta.exportedAt).toLocaleString('ko')} />
                        </div>
                        {preview.shiftTypes && (
                            <p className="text-[11px] text-surface-400">근무종류: {preview.shiftTypes.map(st => st.code).join(', ')}</p>
                        )}
                        <div className="flex gap-2 pt-1">
                            <button
                                onClick={handleRestore}
                                disabled={restoring}
                                className="bg-amber-600 hover:bg-amber-700 text-white text-sm px-4 py-2 rounded-lg font-medium flex items-center gap-2 transition-colors"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182" /></svg>
                                {restoring ? '복원 중...' : 'Firestore에 복원'}
                            </button>
                            <button onClick={() => setPreview(null)} className="btn-secondary text-sm">취소</button>
                        </div>
                        <p className="text-[10px] text-amber-600 dark:text-amber-400">⚠️ 복원 시 현재 근무표가 백업 파일로 덮어씌워집니다.</p>
                    </div>
                )}
            </div>
        </div>
    );
}

function InfoChip({ label, value }: { label: string; value: string }) {
    return (
        <div className="bg-white dark:bg-surface-900 rounded-lg p-2 border border-surface-200 dark:border-surface-700">
            <p className="text-surface-400 text-[10px]">{label}</p>
            <p className="text-surface-700 dark:text-surface-200 font-medium truncate">{value}</p>
        </div>
    );
}

function downloadJson(data: unknown, filename: string) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}
