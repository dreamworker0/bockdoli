/**
 * useOrgSettings — 기관 설정 로드/저장
 */
import { useState, useEffect, useCallback } from 'react';
import { useToast } from './useToast';
import { getOrgSettings, saveOrgSettings } from '../lib/firestore';
import type { OrgSettings } from '../types';
import { DEFAULT_ORG_SETTINGS } from '../types';

export default function useOrgSettings(orgId: string | undefined) {
    const { showToast } = useToast();
    const [settings, setSettings] = useState<OrgSettings>(DEFAULT_ORG_SETTINGS);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!orgId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- early return guard
            setSettings(DEFAULT_ORG_SETTINGS);
            setLoading(false);
            return;
        }
        setLoading(true);
        getOrgSettings(orgId)
            .then(data => setSettings(data))
            .catch(err => {
                console.error('기관 설정 로드 실패:', err);
                setSettings(DEFAULT_ORG_SETTINGS);
            })
            .finally(() => setLoading(false));
    }, [orgId]);

    const updateSettings = useCallback(async (updates: Partial<OrgSettings>) => {
        if (!orgId) return;
        const newSettings = { ...settings, ...updates };
        setSettings(newSettings);
        try {
            await saveOrgSettings(orgId, newSettings);
            showToast('설정이 저장되었습니다.', 'success');
        } catch (err) {
            console.error('기관 설정 저장 실패:', err);
            showToast('설정 저장에 실패했습니다.', 'error');
            // 롤백
            setSettings(settings);
        }
    }, [orgId, settings, showToast]);

    return { settings, loading, updateSettings };
}
