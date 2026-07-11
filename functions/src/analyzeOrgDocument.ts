/**
 * analyzeOrgDocument — AI 비영리단체 증빙서류 자동 검증
 *
 * 1. autoVerifyDocument: Firestore 트리거 (자동)
 *    - organizations/{orgId} 문서에 uniqueNumberImageUrl이 추가되면 실행
 *    - Gemini로 이미지 분석 + classifyByBizNumber 보조 판별
 *    - 비영리 확정 시 자동 승인 + EmailJS 이메일
 *    - 영리/중복 시 자동 거절 + Nodemailer 이메일
 *
 * 2. manualAnalyzeDocument: onCall (수동 재분석)
 *    - 슈퍼관리자가 AI 분석 버튼으로 호출
 */
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { GoogleGenAI } from "@google/genai";
import * as emailjs from "@emailjs/nodejs";
import * as nodemailer from "nodemailer";
import * as https from "https";
import sharp from "sharp";
import { log, generateInviteCode } from "./helpers";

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

// ─── Constants ───
const SERVICE_URL = "https://bockdoli.web.app";
const FN = "analyzeOrgDocument";

// ─── Gemini 프롬프트 ───
function buildPrompt(orgName: string): string {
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

/**
 * Firebase Storage URL에서 파일 다운로드 → base64 변환
 * 이미지: sharp로 1024px 리사이즈 + JPEG 80% 압축
 * PDF: 원본 그대로 전달 (Gemini가 PDF 직접 처리)
 */
function downloadFileAsBase64(fileUrl: string): Promise<FileInfo> {
    return new Promise((resolve, reject) => {
        const get = (url: string): void => {
            https.get(url, (res) => {
                // 리다이렉트 따라가기
                if (res.statusCode === 301 || res.statusCode === 302) {
                    return get(res.headers.location as string);
                }
                const chunks: Buffer[] = [];
                res.on("data", (chunk: Buffer) => chunks.push(chunk));
                res.on("end", async () => {
                    try {
                        const buffer = Buffer.concat(chunks);
                        const contentType = ((res.headers["content-type"] as string) || "image/jpeg").split(";")[0].trim();

                        // PDF는 리사이즈 불가 → 원본 그대로
                        if (contentType === "application/pdf") {
                            resolve({
                                base64: buffer.toString("base64"),
                                mimeType: contentType,
                            });
                            return;
                        }

                        // 이미지: 1024px 리사이즈 + JPEG 80% 압축
                        const resized = await sharp(buffer)
                            .resize({ width: 1024, withoutEnlargement: true })
                            .jpeg({ quality: 80 })
                            .toBuffer();

                        const originalKB = (buffer.length / 1024).toFixed(0);
                        const resizedKB = (resized.length / 1024).toFixed(0);
                        log("INFO", "analyzeOrgDocument", `이미지 리사이즈: ${originalKB}KB → ${resizedKB}KB`);

                        resolve({
                            base64: resized.toString("base64"),
                            mimeType: "image/jpeg",
                        });
                    } catch (err: any) {
                        // 리사이즈 실패 시 원본 사용
                        const buffer = Buffer.concat(chunks);
                        log("WARNING", "analyzeOrgDocument", `이미지 리사이즈 실패, 원본 사용: ${err.message}`);
                        resolve({
                            base64: buffer.toString("base64"),
                            mimeType: ((res.headers["content-type"] as string) || "image/jpeg").split(";")[0].trim(),
                        });
                    }
                });
                res.on("error", reject);
            }).on("error", reject);
        };
        get(fileUrl);
    });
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



/**
 * 승인 이메일 발송 (EmailJS — 서버 사이드)
 */
async function sendApprovalEmailServer(
    recipientEmail: string,
    orgName: string,
    inviteCode: string,
    pubKey: string,
    privKey: string
): Promise<boolean> {
    try {
        const response = await emailjs.send(
            process.env.EMAILJS_SERVICE_ID!,
            process.env.EMAILJS_TEMPLATE_ID!,
            {
                to_email: recipientEmail,
                to_name: orgName,
                name: orgName,
                org_name: orgName,
                invite_code: inviteCode,
                service_url: SERVICE_URL,
            },
            { publicKey: pubKey, privateKey: privKey }
        );
        log("INFO", FN, `승인 이메일 발송 성공: ${recipientEmail}`, { status: response.status });
        return true;
    } catch (err: any) {
        log("ERROR", FN, `승인 이메일 발송 실패: ${recipientEmail}`, { error: err.message || err });
        return false;
    }
}

/**
 * 거부 이메일 발송 (Nodemailer — Gmail SMTP)
 */
async function sendRejectionEmail(recipientEmail: string, orgName: string, reason: string): Promise<boolean> {
    try {
        const transporter = nodemailer.createTransport({
            service: "gmail",
            auth: {
                user: process.env.GMAIL_USER,
                pass: process.env.GMAIL_APP_PASSWORD,
            },
        });

        await transporter.sendMail({
            from: `"복돌이 시스템" <${process.env.GMAIL_USER}>`,
            to: recipientEmail,
            subject: `[복돌이] 기관 신청 결과 안내: ${orgName}`,
            html: `
                <div style="font-family: 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #EF4444, #DC2626); color: white; padding: 24px; border-radius: 12px 12px 0 0;">
                        <h2 style="margin: 0; font-size: 20px;">기관 신청이 승인되지 않았습니다</h2>
                    </div>
                    <div style="background: #F8FAFC; padding: 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 12px 12px;">
                        <table style="width: 100%; border-collapse: collapse;">
                            <tr>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; color: #64748B; width: 100px;">기관명</td>
                                <td style="padding: 12px 0; border-bottom: 1px solid #E2E8F0; font-weight: 600; color: #1E293B;">${orgName}</td>
                            </tr>
                            <tr>
                                <td style="padding: 12px 0; color: #64748B;">거부 사유</td>
                                <td style="padding: 12px 0; color: #DC2626; font-weight: 600;">${reason}</td>
                            </tr>
                        </table>
                        <div style="margin-top: 20px; padding: 16px; background: #FEF2F2; border-radius: 8px; border: 1px solid #FECACA;">
                            <p style="margin: 0; color: #991B1B; font-size: 14px;">
                                문의사항이 있으시면 관리자에게 연락해 주세요.
                            </p>
                        </div>
                    </div>
                    <p style="text-align: center; color: #94A3B8; font-size: 12px; margin-top: 16px;">
                        이 메일은 복돌이 시스템에서 자동 발송되었습니다.
                    </p>
                </div>
            `,
        });
        log("INFO", FN, `거부 이메일 발송 성공: ${recipientEmail}`);
        return true;
    } catch (err: any) {
        log("ERROR", FN, `거부 이메일 발송 실패: ${recipientEmail}`, { error: err.message });
        return false;
    }
}

// ═══════════════════════════════════════════════════════
//  핵심 분석 로직 (autoVerify + manual 공유)
// ═══════════════════════════════════════════════════════

async function analyzeDocument(orgId: string, orgData: any) {
    const orgName = orgData.name;
    const imageUrl = orgData.uniqueNumberImageUrl;
    const applicantEmail = orgData.applicantEmail;

    log("INFO", FN, `기관 ${orgName} (${orgId}) AI 분석 시작`);

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    // Storage에서 파일 다운로드 → base64 변환
    const fileInfo = await downloadFileAsBase64(imageUrl);

    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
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

    const text = (response as any).text.trim();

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
    } catch (parseErr: any) {
        log("WARNING", FN, "JSON 파싱 실패", { raw: text.substring(0, 200), error: parseErr.message });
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
    const updateData: any = {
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
        updateData.aiVerifyDetail.rejected = true;
        updateData.aiVerifyDetail.reason =
            "영리 목적의 사업자등록증이 제출되었습니다. 본 서비스는 비영리단체 전용입니다.";

        if (applicantEmail) {
            await sendRejectionEmail(applicantEmail, orgName, updateData.aiVerifyDetail.reason);
        }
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
            updateData.aiVerifyDetail.rejected = true;
            updateData.aiVerifyDetail.reason =
                `동일한 고유번호(${result.uniqueNumber})로 이미 ${existingStatus} 기관이 있습니다.`;

            log("INFO", FN, `기관 ${orgName} (${orgId}) 중복 고유번호 거절: ${result.uniqueNumber}`);

            if (applicantEmail) {
                await sendRejectionEmail(applicantEmail, orgName, updateData.aiVerifyDetail.reason);
            }
        }
    }

    // ─── AI 검증 통과 → 자동 승인 ───
    if (aiVerified && updateData.status !== "rejected") {
        const inviteCode = generateInviteCode();
        updateData.status = "approved";
        updateData.approvedAt = new Date();
        updateData.inviteCode = inviteCode;

        // 초대 코드는 가입 자격을 부여하는 비밀값 — 로그에 남기지 않는다
        log("INFO", FN, `기관 ${orgName} (${orgId}) AI 자동 승인! (초대코드는 신청자 이메일로 발송)`);

        if (applicantEmail) {
            await sendApprovalEmailServer(
                applicantEmail, orgName, inviteCode,
                process.env.EMAILJS_PUBLIC_KEY!, process.env.EMAILJS_PRIVATE_KEY!
            );
        } else {
            log("WARNING", FN, "신청자 이메일 없음, 이메일 발송 스킵");
        }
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
            await analyzeDocument(orgId, after);
        } catch (error: any) {
            log("ERROR", FN, `기관 ${after.name} (${orgId}) AI 자동 분석 실패`, {
                error: error.message,
                stack: error.stack,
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
            const result = await analyzeDocument(orgId, freshDoc.data()!);
            return result;
        } catch (error: any) {
            log("ERROR", FN, `수동 재분석 실패: ${orgId}`, { error: error.message });
            throw new HttpsError("internal", "AI 분석 중 오류가 발생했습니다: " + error.message);
        }
    }
);
