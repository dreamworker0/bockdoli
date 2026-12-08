/**
 * useOrgApplication — 기관 사용 신청 폼 로직 훅
 * 폼 상태, 파일 처리(검증/압축/드래그), 제출(익명로그인+업로드+OCR) 관리
 */
import { useState, useRef, useEffect, useCallback, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { updateOrganization } from '../lib/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth as firebaseAuth } from '../lib/firebase';
import { storage } from '../lib/firebaseStorage';
import { signInAnonymously } from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { logout } from '../lib/auth';
import { APP_CHECK_FAILED_MESSAGE } from '../lib/errors';
import { formatPhoneNumber, isMobilePhone } from '../lib/formatters';

// 허용 파일 타입
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

/**
 * 이미지 압축 (최대 1200px, JPEG 70%)
 */
function compressImage(file: File): Promise<Blob> {
    return new Promise((resolve) => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const img = new Image();
        img.onload = () => {
            const maxSize = 1200;
            let { width, height } = img;
            if (width > height && width > maxSize) {
                height = (height * maxSize) / width;
                width = maxSize;
            } else if (height > maxSize) {
                width = (width * maxSize) / height;
                height = maxSize;
            }
            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(img, 0, 0, width, height);
            canvas.toBlob((blob) => resolve(blob as Blob), 'image/jpeg', 0.7);
        };
        img.src = URL.createObjectURL(file);
    });
}

/**
 * 진행 중인 신청 — 신청서 생성 뒤 서류 업로드·URL 저장이 실패했을 때, 다시 제출하면
 * 같은 신청서에 이어서 진행하기 위해 기억한다(재시도마다 서류 없는 신청서가 쌓이지 않게).
 * key가 달라지면(입력값·파일 변경) 새 신청으로 본다 — 신청자는 생성된 신청서의 다른 필드를 고칠 수 없다.
 */
interface PendingAttempt {
    key: string;
    orgId: string;
    /** 신청서 생성 시각(ms) — 서버가 방치 신청을 지우기 전에만 이어쓴다 */
    createdAt: number;
    /** 업로드까지 끝났으면 다운로드 URL — 재시도 시 업로드를 건너뛴다(기존 파일 덮어쓰기는 규칙상 불가) */
    imageUrl?: string;
}

/**
 * 이어쓰기 유효 시간 — 서버 autoPurgeOrgs가 서류 없는 신청을 24시간 뒤 지우므로 그보다 짧게 둔다.
 * 지나면 이미 지워졌을 수 있는 신청서 대신 새 신청으로 시작한다(지워진 신청서에 계속 이어쓰다 막히지 않게).
 */
const ATTEMPT_RESUME_MS = 12 * 60 * 60 * 1000;

function attemptKey(form: { orgName: string; applicantName: string; applicantEmail: string; applicantPhone: string }, file: File): string {
    return JSON.stringify([form.orgName, form.applicantName, form.applicantEmail, form.applicantPhone, file.name, file.size, file.lastModified]);
}

export default function useOrgApplication() {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const attemptRef = useRef<PendingAttempt | null>(null);
    const currentUser = firebaseAuth.currentUser;

    // 비인증 상태일 때 익명 로그인 (Storage 보안 규칙 인증 체크용)
    useEffect(() => {
        if (!firebaseAuth.currentUser) {
            signInAnonymously(firebaseAuth).catch((err) => {
                console.warn('익명 로그인 실패:', err.message);
            });
        }
        return () => {
            if (firebaseAuth.currentUser?.isAnonymous) {
                logout().catch(() => { });
            }
        };
    }, []);

    // 폼 상태
    const [form, setForm] = useState({
        applicantName: currentUser?.displayName || '',
        orgName: '',
        applicantEmail: currentUser?.email || '',
        applicantPhone: '',
    });
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [ocrStatus, setOcrStatus] = useState(''); // '' | 'uploading' | 'analyzing' | 'done'
    const [error, setError] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const [success, setSuccess] = useState(false);
    const [agreeTerms, setAgreeTerms] = useState(false);
    const [agreePrivacy, setAgreePrivacy] = useState(false);

    // 폼 입력 핸들러
    const handleChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    }, []);

    const handlePhoneChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        const formatted = formatPhoneNumber(e.target.value);
        setForm(prev => ({ ...prev, applicantPhone: formatted }));
    }, []);

    // 파일 검증 및 설정
    const processFile = useCallback((file: File | undefined) => {
        if (!file) return;
        if (!ALLOWED_TYPES.includes(file.type)) {
            setError('JPG, PNG 이미지 또는 PDF 파일만 업로드 가능합니다.');
            return;
        }
        if (file.size > MAX_FILE_SIZE) {
            setError('파일 크기는 5MB 이하여야 합니다.');
            return;
        }
        setError('');
        setImageFile(file);
        setImagePreview(URL.createObjectURL(file));
    }, []);

    const handleImageChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
        processFile(e.target.files?.[0]);
    }, [processFile]);

    // 드래그 앤 드롭
    const handleDragOver = useCallback((e: DragEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    }, []);

    const handleDragLeave = useCallback((e: DragEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    }, []);

    const handleDrop = useCallback((e: DragEvent<HTMLElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        processFile(e.dataTransfer.files[0]);
    }, [processFile]);

    // 제출
    const handleSubmit = useCallback(async (e: FormEvent) => {
        e.preventDefault();

        if (!form.orgName || !form.applicantName || !form.applicantEmail || !form.applicantPhone) {
            setError('필수 항목을 모두 입력해주세요.');
            return;
        }
        // 승인·반려 결과가 카카오 알림톡으로 가므로 유선 번호는 받지 않는다(서버도 같은 규칙으로 검증)
        if (!isMobilePhone(form.applicantPhone)) {
            setError('카카오톡을 쓰는 휴대폰 번호(010으로 시작)를 입력해주세요.');
            return;
        }
        if (!imageFile) {
            setError('비영리 증빙서류를 업로드해주세요.');
            return;
        }

        setLoading(true);
        setError('');

        try {
            // 인증 상태 확인
            if (!firebaseAuth.currentUser) {
                try {
                    await signInAnonymously(firebaseAuth);
                } catch (authErr) {
                    console.error('익명 로그인 실패:', authErr);
                    setError('인증에 실패했습니다. 페이지를 새로고침 후 다시 시도해주세요.');
                    setLoading(false);
                    return;
                }
            }

            // 같은 입력으로 다시 제출한 경우 — 앞서 만든 신청서에 이어서 진행
            const key = attemptKey(form, imageFile);
            const resumable = attemptRef.current?.key === key
                && Date.now() - attemptRef.current.createdAt < ATTEMPT_RESUME_MS;
            if (!resumable) attemptRef.current = null;

            // 1. 기관 신청 생성 — 서버(submitOrgApplication)가 검증·생성 (클라 직접 생성 차단)
            setOcrStatus('uploading');
            if (!attemptRef.current) {
                const functions = getFunctions(undefined, 'asia-northeast3');
                const submit = httpsCallable<
                    { orgName: string; applicantName: string; applicantEmail: string; applicantPhone: string },
                    { orgId: string }
                >(functions, 'submitOrgApplication', {
                    // 서버가 consumeAppCheckToken으로 토큰을 1회 소비하므로 매 호출마다 1회용 토큰을 발급받는다
                    limitedUseAppCheckTokens: true,
                });
                const { data: submitResult } = await submit({
                    orgName: form.orgName,
                    applicantName: form.applicantName,
                    applicantEmail: form.applicantEmail,
                    applicantPhone: form.applicantPhone,
                });
                attemptRef.current = { key, orgId: submitResult.orgId, createdAt: Date.now() };
            }
            const attempt = attemptRef.current;
            const orgId = attempt.orgId;

            // 2. 파일 업로드 (이전 시도에서 끝났으면 건너뜀)
            if (!attempt.imageUrl) {
                let fileToUpload: Blob = imageFile;
                let finalMimeType = imageFile.type;

                if (imageFile.type.startsWith('image/')) {
                    setOcrStatus('uploading');
                    fileToUpload = await compressImage(imageFile);
                    finalMimeType = 'image/jpeg';
                }

                const fileExt = finalMimeType === 'application/pdf' ? 'pdf' : 'jpg';
                const storageRef = ref(storage, `organizations/${orgId}/uniqueNumberImage.${fileExt}`);
                try {
                    await uploadBytes(storageRef, fileToUpload, {
                        contentType: finalMimeType,
                        // storage.rules: 업로더 본인만 재조회 가능하도록 표시 (신청자 격리)
                        customMetadata: { uploaderUid: firebaseAuth.currentUser?.uid || '' },
                    });
                } catch (uploadErr) {
                    // 이전 시도에서 업로드는 됐는데 URL 조회가 실패한 경우 — 기존 파일 덮어쓰기는 규칙상 거부되므로
                    // 이미 올라간 파일의 URL을 그대로 쓴다(업로더 본인은 읽기 허용). 그 외 오류는 그대로 던진다.
                    if ((uploadErr as { code?: string })?.code !== 'storage/unauthorized') throw uploadErr;
                }
                attempt.imageUrl = await getDownloadURL(storageRef);
            }

            // 3. 이미지 URL 저장 → AI 분석 트리거
            setOcrStatus('analyzing');
            await updateOrganization(orgId, { uniqueNumberImageUrl: attempt.imageUrl });

            attemptRef.current = null;
            setOcrStatus('done');
            setSuccess(true);
        } catch (err) {
            // 서버(submitOrgApplication)의 형식 검증 메시지는 그대로 노출 — 클라는 필수값만 검사
            const code = (err as { code?: string })?.code || '';
            const message = (err as { message?: string })?.message || '';
            if (code.includes('invalid-argument') && message) {
                setError(message);
            } else if (code === 'functions/unauthenticated') {
                // 익명 로그인은 위에서 보장되므로 Callable의 unauthenticated는 App Check 거부
                setError(APP_CHECK_FAILED_MESSAGE);
            } else if (attemptRef.current) {
                // 신청서는 만들어졌고 서류 단계에서 실패 — 다시 제출하면 같은 신청서에 이어서 진행한다
                setError('증빙서류 전송 중 오류가 발생했습니다. 입력 내용을 그대로 두고 다시 신청하기를 누르면 이어서 진행됩니다.');
            } else {
                setError('신청 중 오류가 발생했습니다. 다시 시도해주세요.');
            }
            console.error(err);
        } finally {
            setLoading(false);
            setOcrStatus('');
        }
    }, [form, imageFile]);

    // 뒤로가기 (익명 세션 정리)
    const handleGoBack = useCallback(async (navigate: (path: string) => void) => {
        if (firebaseAuth.currentUser?.isAnonymous) {
            await logout();
        }
        navigate('/');
    }, []);

    return {
        // 상태
        form, imageFile, imagePreview, loading, ocrStatus,
        error, isDragging, success, agreeTerms, agreePrivacy,
        fileInputRef, currentUser,
        // 세터
        setAgreeTerms, setAgreePrivacy,
        // 핸들러
        handleChange, handlePhoneChange, handleImageChange,
        handleDragOver, handleDragLeave, handleDrop,
        handleSubmit, handleGoBack,
    };
}
