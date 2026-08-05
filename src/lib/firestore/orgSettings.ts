/**
 * Firestore — 기관 설정 (Organization Settings)
 * 경로: organizations/{orgId}/meta/settings
 */
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebaseDb';
import type { OrgSettings } from '../../types';
import { DEFAULT_ORG_SETTINGS } from '../../types';

/** 기관 설정 조회 */
export const getOrgSettings = async (orgId: string): Promise<OrgSettings> => {
    const snap = await getDoc(doc(db, 'organizations', orgId, 'meta', 'settings'));
    if (snap.exists()) return snap.data() as OrgSettings;
    return { ...DEFAULT_ORG_SETTINGS };
};

/** 기관 설정 저장 */
export const saveOrgSettings = async (orgId: string, settings: OrgSettings): Promise<void> => {
    await setDoc(doc(db, 'organizations', orgId, 'meta', 'settings'), settings);
};
