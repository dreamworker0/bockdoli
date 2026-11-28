/**
 * analyzeOrgDocument — AI 비영리단체 증빙서류 자동 검증
 *
 * 1. autoVerifyDocument: Firestore 트리거 (자동)
 *    - organizations/{orgId} 문서에 uniqueNumberImageUrl이 추가되면 실행
 *    - Gemini로 이미지 분석 + classifyByBizNumber 보조 판별
 *    - 비영리 확정 시 자동 승인 + Nodemailer 이메일
 *    - 영리/중복 시 자동 거절 + Nodemailer 이메일
 *
 * 2. manualAnalyzeDocument: onCall (수동 재분석)
 *    - 슈퍼관리자가 AI 분석 버튼으로 호출
 */
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { GoogleGenAI } from "@google/genai";
import { getStorage } from "firebase-admin/storage";
import sharp from "sharp";
import { log, generateInviteCode } from "./helpers";
import { sendApprovalMail } from "./orgApprovalEmail";
import { sendRejectionMail } from "./orgRejectionEmail";
import { sendApprovalAlimtalk, sendRejectionAlimtalk } from "./alimtalk";

// ─── Interfaces ───
interface FileInfo {
    base64: string;
    mimeType: string;
}

interface AnalysisResult {
    documentType: string;
    uniqueNumber: string | null;
    extractedName: string | null;
    nameMatch: boolean;
    address: string | null;
}

interface BizClassification {
    score: number;
    result?: string;
}

/** 분석에 쓰는 organizations/{orgId} 문서 필드 (Firestore 원본이라 런타임 검증은 하지 않는다) */
interface OrgApplicationData {
    name: string;
    uniqueNumberImageUrl?: unknown;
    applicantEmail?: string;
    applicantPhone?: string;
    applicantName?: string;
    createdAt?: { toDate?: () => Date };
}

interface AiVerifyDetail {
    documentType: string;
    uniqueNumber: string | null;
    extractedName: string | null;
    nameMatch: boolean;
    address: string | null;
    bizScore: number;
    rejected?: boolean;
    reason?: string;
}

/** 분석 결과로 organizations/{orgId}에 쓰는 필드 */
interface OrgAnalysisUpdate {
    aiVerified: boolean;
    aiVerifyDetail: AiVerifyDetail;
    uniqueNumber: string;
    address: string;
    status?: "approved" | "rejected";
    rejectedAt?: Date;
    approvedAt?: Date;
    inviteCode?: string;
}

// ─── Constants ───
const FN = "analyzeOrgDocument";

// ─── Gemini 프롬프트 ───
/**
 * 증빙서류 판독 모델 (2026-11-28 선정, 사고 수준은 모델 기본값 MINIMAL)
 *
 * 가상 서류 10종(고유번호증·영리/비영리 사업자등록증·개인사업자·줄임말 기관명·저해상도 기울어진 사진·
 * 원근·그림자 있는 휴대폰 사진) × 2회를 같은 프롬프트·전처리로 비교:
 *  - gemini-3.5-flash-lite: 전부 정답(유형·고유번호·단체명·기관명 일치), 응답 1.6초, 건당 약 $0.0007
 *  - gemini-2.5-flash(이전): 전부 정답이나 5초·건당 $0.0017. 2026-12-01부터 3.5-flash-lite로 자동 라우팅 예정
 *  - gemini-3.8-flash·gemini-4-hydrogen(LOW): 정확도 차이 없이 3~8배 비싸고 2~3배 느림
 * 서류 판독은 정형 필드 추출이라 상위 모델의 이점이 없었다. 오판이 늘면 3.8-flash로 올려 비교한다.
 */
export const DOCUMENT_MODEL = "gemini-3.5-flash-lite";

export function buildPrompt(orgName: string): string {
    return `이 문서 이미지를 분석해주세요. 이 문서는 한국의 공문서입니다.

다음 정보를 추출하고 판단해주세요:

1. "documentType": 문서 유형을 판별해주세요. 다음 중 하나:
   - "고유번호증" — 비영리법인/단체의 고유번호증
   - "사업자등록증(비영리)" — 비영리법인/단체의 사업자등록증 (법인 종류가 비영리사단법인, 비영리재단법인, 사회복지법인, 비영리민간단체 등에 해당)
   - "사업자등록증(영리)" — 영리 목적의 일반 기업 사업자등록증 (주식회사, 유한회사, 개인사업자 등)
   - "기타" — 위에 해당하지 않는 경우

   판별 팁: 사업자등록증에서 '법인명(단체명)', '법인등록번호', '종목', '업태' 등을 확인하세요.
   비영리법인은 보통 법인 종류에 '비영리', '사회복지', '재단법인', '사단법인' 등이 포함됩니다.

2. "uniqueNumber": 고유번호(또는 사업자등록번호) 추출 (예: "123-82-12345")

3. "extractedName": 문서에 기재된 단체명(기관명, 법인명, 상호) 추출

4. "address": 문서에 기재된 소재지(주소) 추출

5. "nameMatch": 입력된 기관명 "${orgName}"과 추출된 단체명이 의미상 일치하는지 판단 (true/false)
   - 약칭이나 부분 포함도 일치로 판단 (예: "행복복지관" ↔ "사회복지법인 행복복지관" → true)

반드시 아래 JSON 형식으로만 응답해주세요:
{
  "documentType": "고유번호증 또는 사업자등록증(비영리) 또는 사업자등록증(영리) 또는 기타",
  "uniqueNumber": "추출된 번호",
  "extractedName": "추출된 단체명",
  "address": "추출된 주소",
  "nameMatch": true 또는 false
}

값을 확인할 수 없는 경우 null로 표시해주세요.`;
}

// ═══════════════════════════════════════════════════════
//  유틸리티 함수
// ═══════════════════════════════════════════════════════

/** 증빙서류 최대 크기 — 업로드 규칙(5MB)보다 여유 있게 10MB */
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/**
 * 증빙서류 다운로드 URL에서 Storage 객체 경로를 꺼낸다.
 *
 * 임의 URL을 HTTP로 받지 않는다 — 신청자가 uniqueNumberImageUrl을 바꿀 수 있으므로
 * 외부 주소 요청(SSRF)·대용량 응답(메모리 고갈)·무관한 파일 분석을 막기 위해
 * 이 기관 폴더의 고유번호증 파일(organizations/{orgId}/uniqueNumberImage.jpg|pdf)만 허용하고,
 * 실제 읽기는 Admin SDK로 기본 버킷에서 직접 한다.
 * 형식이 맞지 않으면 null.
 */
export function resolveDocumentPath(fileUrl: unknown, orgId: string, defaultBucket: string): string | null {
    if (typeof fileUrl !== "string" || fileUrl.length > 2048) return null;
    let url: URL;
    try {
        url = new URL(fileUrl);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" || url.hostname !== "firebasestorage.googleapis.com" || url.port !== "") {
        return null;
    }
    // /v0/b/{bucket}/o/{인코딩된 객체 경로}
    const match = url.pathname.match(/^\/v0\/b\/([^/]+)\/o\/([^/]+)$/);
    if (!match) return null;
    const [, bucket, encodedPath] = match;
    if (bucket !== defaultBucket) return null;
    let objectPath: string;
    try {
        objectPath = decodeURIComponent(encodedPath);
    } catch {
        return null;
    }
    const prefix = `organizations/${orgId}/`;
    if (!objectPath.startsWith(prefix)) return null;
    return /^uniqueNumberImage\.(jpg|pdf)$/.test(objectPath.slice(prefix.length)) ? objectPath : null;
}

/**
 * 기관 증빙서류를 Storage에서 읽어 base64로 변환
 * 이미지: sharp로 1024px 리사이즈 + JPEG 80% 압축
 * PDF: 원본 그대로 전달 (Gemini가 PDF 직접 처리)
 */
async function downloadFileAsBase64(fileUrl: unknown, orgId: string): Promise<FileInfo> {
    const bucket = getStorage().bucket();
    const objectPath = resolveDocumentPath(fileUrl, orgId, bucket.name);
    if (!objectPath) {
        throw new Error("허용되지 않은 증빙서류 URL입니다 (이 기관의 Storage 고유번호증 파일만 분석).");
    }

    const file = bucket.file(objectPath);
    const [metadata] = await file.getMetadata();
    const size = Number(metadata.size ?? 0);
    if (!Number.isFinite(size) || size <= 0 || size > MAX_DOCUMENT_BYTES) {
        throw new Error(`증빙서류 크기가 허용 범위를 벗어났습니다: ${size} bytes`);
    }
    const contentType = (metadata.contentType || "").split(";")[0].trim();
    const [buffer] = await file.download();

    // PDF는 리사이즈 불가 → 원본 그대로
    if (contentType === "application/pdf") {
        return { base64: buffer.toString("base64"), mimeType: contentType };
    }
    if (!contentType.startsWith("image/")) {
        throw new Error(`지원하지 않는 증빙서류 형식: ${contentType || "(없음)"}`);
    }

    try {
        // 이미지: 1024px 리사이즈 + JPEG 80% 압축
        const resized = await sharp(buffer)
            .resize({ width: 1024, withoutEnlargement: true })
            .jpeg({ quality: 80 })
            .toBuffer();
        log("INFO", FN, `이미지 리사이즈: ${(buffer.length / 1024).toFixed(0)}KB → ${(resized.length / 1024).toFixed(0)}KB`);
        return { base64: resized.toString("base64"), mimeType: "image/jpeg" };
    } catch (err) {
        // 리사이즈 실패 시 원본 사용
        log("WARNING", FN, `이미지 리사이즈 실패, 원본 사용: ${(err as Error).message}`);
        return { base64: buffer.toString("base64"), mimeType: contentType };
    }
}

/**
 * 사업자번호 중간 2자리 + 키워드 기반 비영리 판별 보조 함수
 */
function classifyByBizNumber(bizNumber: string | null, orgName: string | null, documentType: string): BizClassification {
    let score = 0;

    // 고유번호증이면 즉시 비영리 확정
    if (documentType === "고유번호증") {
        return { score: 100, result: "비영리 확정" };
    }

    // 사업자번호 중간 2자리 추출
    if (bizNumber) {
        const bizMatch = bizNumber.match(/\d{3}-(\d{2})-\d{5}/);
        const mid = bizMatch ? bizMatch[1] : null;

        if (mid === "82") score += 40;      // 비영리 고유번호 체계
        else if (mid === "81") score -= 40; // 영리 법인
        else if (mid === "80") score -= 30; // 영리 개인사업자
    }

    // 단체명 키워드 분석
    const name = (orgName || "").toLowerCase();
    if (name.includes("사단법인")) score += 30;
    if (name.includes("재단법인")) score += 30;
    if (name.includes("사회복지")) score += 40;
    if (name.includes("비영리")) score += 30;
    if (name.includes("복지관")) score += 20;
    if (name.includes("복지센터")) score += 20;
    if (name.includes("주식회사") || name.includes("(주)")) score -= 50;
    if (name.includes("유한회사") || name.includes("유한책임")) score -= 40;

    return { score };
}



// ═══════════════════════════════════════════════════════
//  핵심 분석 로직 (autoVerify + manual 공유)
// ═══════════════════════════════════════════════════════

async function analyzeDocument(orgId: string, orgData: OrgApplicationData) {
    const orgName = orgData.name;
    const imageUrl = orgData.uniqueNumberImageUrl;
    const applicantEmail = orgData.applicantEmail;
    const applicantPhone = orgData.applicantPhone;
    const applicantName = orgData.applicantName || "신청자";
    // 신청 일자 (알림톡 반려 템플릿 변수) — Firestore Timestamp → YYYY-MM-DD
    const createdAtDate: Date | null = orgData.createdAt?.toDate ? orgData.createdAt.toDate() : null;
    const appliedDate = createdAtDate
        ? `${createdAtDate.getFullYear()}-${String(createdAtDate.getMonth() + 1).padStart(2, "0")}-${String(createdAtDate.getDate()).padStart(2, "0")}`
        : "-";

    log("INFO", FN, `기관 ${orgName} (${orgId}) AI 분석 시작`);

    // API 버전을 명시한다 — @google/genai v3 부터 기본값이 v1beta → v1 로 바뀌었다.
    // DOCUMENT_MODEL은 v1 에서 이미지+텍스트 판독 동작을 확인했다(2026-11-28).
    // -latest 별칭이나 preview 모델로 바꾸면 v1 에 없을 수 있으니 'v1beta' 로 함께 바꾼다.
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, apiVersion: "v1" });

    // Storage에서 파일 다운로드 → base64 변환
    const fileInfo = await downloadFileAsBase64(imageUrl, orgId);

    const response = await ai.models.generateContent({
        model: DOCUMENT_MODEL,
        contents: [
            {
                role: "user",
                parts: [
                    { inlineData: { data: fileInfo.base64, mimeType: fileInfo.mimeType } },
                    { text: buildPrompt(orgName) },
                ],
            },
        ],
    });

    // 차단·빈 응답이면 text 가 undefined — 빈 문자열로 두면 아래 파싱이 기본값(기타)으로 떨어진다
    const text = response.text?.trim() ?? "";

    // JSON 파싱
    const result: AnalysisResult = {
        documentType: "기타",
        uniqueNumber: null,
        extractedName: null,
        nameMatch: false,
        address: null,
    };

    try {
        const jsonMatch = text.match(/\{[\s\S]*?\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            result.documentType = parsed.documentType || "기타";
            result.uniqueNumber = parsed.uniqueNumber || null;
            result.extractedName = parsed.extractedName || null;
            result.nameMatch = parsed.nameMatch === true;
            result.address = parsed.address || null;
        }
    } catch (parseErr: unknown) {
        log("WARNING", FN, "JSON 파싱 실패", { raw: text.substring(0, 200), error: (parseErr as Error).message });
    }



    // 사업자번호 보조 판별
    const bizScore = classifyByBizNumber(result.uniqueNumber, result.extractedName, result.documentType);

    let finalDocType = result.documentType;
    if (finalDocType === "기타" && bizScore.score >= 50) {
        finalDocType = "사업자등록증(비영리)";
    }
    if (finalDocType === "사업자등록증(비영리)" && bizScore.score <= -30) {
        finalDocType = "사업자등록증(영리)";
    }

    const isForProfit = finalDocType === "사업자등록증(영리)";
    const isNonProfit = finalDocType === "고유번호증" || finalDocType === "사업자등록증(비영리)";
    const aiVerified = isNonProfit && result.nameMatch === true && result.uniqueNumber != null;

    // Firestore 업데이트 데이터 구성
    const db = getFirestore();
    const updateData: OrgAnalysisUpdate = {
        aiVerified,
        aiVerifyDetail: {
            documentType: finalDocType,
            uniqueNumber: result.uniqueNumber,
            extractedName: result.extractedName,
            nameMatch: result.nameMatch,
            address: result.address,
            bizScore: bizScore.score,
        },
        uniqueNumber: result.uniqueNumber || "",
        address: result.address || "",
    };

    // ─── 영리 사업자등록증 → 자동 거부 ───
    if (isForProfit) {
        updateData.status = "rejected";
        updateData.rejectedAt = new Date();
        const reason = "영리 목적의 사업자등록증이 제출되었습니다. 본 서비스는 비영리단체 전용입니다.";
        updateData.aiVerifyDetail.rejected = true;
        updateData.aiVerifyDetail.reason = reason;

        if (applicantEmail) {
            await sendRejectionMail(applicantEmail, orgName, reason);
        }
        await sendRejectionAlimtalk(applicantPhone, applicantName, orgName, appliedDate, reason);
    }

    // ─── 고유번호 중복 체크 ───
    if (result.uniqueNumber && !isForProfit) {
        const duplicateSnapshot = await db.collection("organizations")
            .where("uniqueNumber", "==", result.uniqueNumber)
            .where("status", "in", ["pending", "approved"])
            .get();

        const realDuplicates = duplicateSnapshot.docs.filter((d) => d.id !== orgId);
        if (realDuplicates.length > 0) {
            const existingOrg = realDuplicates[0].data();
            const existingStatus = existingOrg.status === "approved" ? "승인된" : "대기 중인";
            updateData.status = "rejected";
            updateData.rejectedAt = new Date();
            updateData.aiVerified = false;
            const reason = `동일한 고유번호(${result.uniqueNumber})로 이미 ${existingStatus} 기관이 있습니다.`;
            updateData.aiVerifyDetail.rejected = true;
            updateData.aiVerifyDetail.reason = reason;

            log("INFO", FN, `기관 ${orgName} (${orgId}) 중복 고유번호 거절: ${result.uniqueNumber}`);

            if (applicantEmail) {
                await sendRejectionMail(applicantEmail, orgName, reason);
            }
            await sendRejectionAlimtalk(applicantPhone, applicantName, orgName, appliedDate, reason);
        }
    }

    // ─── AI 검증 통과 → 자동 승인 ───
    if (aiVerified && updateData.status !== "rejected") {
        const inviteCode = generateInviteCode();
        updateData.status = "approved";
        updateData.approvedAt = new Date();
        updateData.inviteCode = inviteCode;

        // 초대 코드는 가입 자격을 부여하는 비밀값 — 로그에 남기지 않는다
        log("INFO", FN, `기관 ${orgName} (${orgId}) AI 자동 승인! (초대코드는 신청자 이메일·알림톡으로 발송)`);

        if (applicantEmail) {
            await sendApprovalMail(applicantEmail, orgName, inviteCode);
        } else {
            log("WARNING", FN, "신청자 이메일 없음, 이메일 발송 스킵");
        }
        await sendApprovalAlimtalk(applicantPhone, applicantName, orgName, inviteCode);
    }

    await db.doc(`organizations/${orgId}`).update(updateData);

    log("INFO", FN, `기관 ${orgName} (${orgId}) AI 분석 완료: ${aiVerified ? "승인 추천" : "거절 추천"}`);

    return { aiVerified, aiVerifyDetail: updateData.aiVerifyDetail };
}

// ═══════════════════════════════════════════════════════
//  1. Firestore 트리거 — 자동 AI 분석
// ═══════════════════════════════════════════════════════

export const autoVerifyDocument = onDocumentUpdated(
    {
        document: "organizations/{orgId}",
        region: "asia-northeast3",
        timeoutSeconds: 120,
        memory: "512MiB",
    },
    async (event) => {
        const before = event.data!.before.data();
        const after = event.data!.after.data();
        const orgId = event.params.orgId;

        // 이미지 URL이 새로 추가된 경우에만 실행 (중복 방지)
        if (!after.uniqueNumberImageUrl) return;
        if (before.uniqueNumberImageUrl === after.uniqueNumberImageUrl) return;
        if (after.aiVerifyDetail) return; // 이미 분석된 경우 스킵

        try {
            await analyzeDocument(orgId, after as OrgApplicationData);
        } catch (error: unknown) {
            log("ERROR", FN, `기관 ${after.name} (${orgId}) AI 자동 분석 실패`, {
                error: (error as Error).message,
                stack: (error as Error).stack,
            });
            // 실패해도 신청은 유지 — 슈퍼관리자가 수동 분석 가능
        }
    }
);

// ═══════════════════════════════════════════════════════
//  2. onCall — 수동 재분석 (슈퍼관리자용)
// ═══════════════════════════════════════════════════════

export const manualAnalyzeDocument = onCall(
    {
        region: "asia-northeast3",
        timeoutSeconds: 120,
        memory: "512MiB",
    },
    async (request) => {
        // 인증 + 슈퍼관리자 확인 (Custom Claim 또는 users 문서 role)
        if (!request.auth) {
            throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
        }

        const db = getFirestore();

        if (request.auth.token.role !== "superAdmin") {
            const callerDoc = await db.doc(`users/${request.auth.uid}`).get();
            if (callerDoc.data()?.role !== "superAdmin") {
                throw new HttpsError("permission-denied", "슈퍼관리자만 호출할 수 있습니다.");
            }
        }

        const { orgId } = request.data;
        if (typeof orgId !== "string" || orgId.length === 0 || orgId.length > 128) {
            throw new HttpsError("invalid-argument", "orgId가 필요합니다.");
        }
        const orgDoc = await db.doc(`organizations/${orgId}`).get();

        if (!orgDoc.exists) {
            throw new HttpsError("not-found", "해당 기관이 존재하지 않습니다.");
        }

        const orgData = orgDoc.data()!;
        if (!orgData.uniqueNumberImageUrl) {
            throw new HttpsError("failed-precondition", "증빙서류 이미지가 없습니다.");
        }

        // 기존 분석 결과 초기화 후 재분석
        await db.doc(`organizations/${orgId}`).update({
            aiVerified: false,
            aiVerifyDetail: null,
        });

        try {
            // 재분석 시 최신 데이터로 다시 읽기
            const freshDoc = await db.doc(`organizations/${orgId}`).get();
            const result = await analyzeDocument(orgId, freshDoc.data() as OrgApplicationData);
            return result;
        } catch (error: unknown) {
            const message = (error as Error).message;
            log("ERROR", FN, `수동 재분석 실패: ${orgId}`, { error: message });
            throw new HttpsError("internal", "AI 분석 중 오류가 발생했습니다: " + message);
        }
    }
);
