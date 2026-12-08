import { useNavigate } from 'react-router-dom';

export default function PrivacyPage() {
    const navigate = useNavigate();

    return (
        <div className="min-h-screen bg-linear-to-br from-surface-50 to-primary-50 dark:from-surface-900 dark:to-surface-900 py-8 px-4">
            <div className="w-full max-w-2xl mx-auto animate-fade-in">
                {/* 뒤로가기 */}
                <button
                    onClick={() => navigate(-1)}
                    className="flex items-center gap-1.5 text-sm text-surface-500 dark:text-surface-400 hover:text-surface-700 dark:text-surface-300 mb-6 transition-colors"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                    </svg>
                    돌아가기
                </button>

                <div className="bg-white dark:bg-surface-800 rounded-2xl shadow-soft p-6 md:p-8 space-y-8">
                    <div className="text-center border-b border-surface-100 dark:border-surface-700 pb-6">
                        <h1 className="text-2xl font-bold text-surface-900 dark:text-surface-100 mb-1">개인정보 처리방침</h1>
                        <p className="text-sm text-surface-400">시행일: 2026년 3월 1일</p>
                    </div>

                    {/* 제1조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제1조 (수집하는 개인정보 항목)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed space-y-3">
                            <p><strong>복돌이</strong>(이하 &quot;서비스&quot;)는 다음의 개인정보를 수집합니다.</p>

                            <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-4 space-y-2">
                                <p className="font-medium text-surface-700 dark:text-surface-300">필수 수집 항목</p>
                                <ul className="list-disc list-inside space-y-1 ml-2">
                                    <li>이메일 주소 (Google OAuth 로그인을 통해 수집)</li>
                                    <li>이름 (Google 계정 표시 이름)</li>
                                </ul>
                            </div>

                            <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-4 space-y-2">
                                <p className="font-medium text-surface-700 dark:text-surface-300">기관 신청 시 수집 항목</p>
                                <ul className="list-disc list-inside space-y-1 ml-2">
                                    <li>휴대폰 번호 (승인·반려 결과 카카오 알림톡 발송용)</li>
                                    <li>기관명</li>
                                    <li>비영리 증빙서류 이미지 (고유번호증 또는 사업자등록증)</li>
                                </ul>
                            </div>

                            <div className="bg-surface-50 dark:bg-surface-800 rounded-xl p-4 space-y-2">
                                <p className="font-medium text-surface-700 dark:text-surface-300">서비스 이용 중 수집 항목</p>
                                <ul className="list-disc list-inside space-y-1 ml-2">
                                    <li>직원 정보 (이름, 이메일, 소속팀 — 기관 관리자가 등록)</li>
                                    <li>근무 스케줄 데이터 (근무표, 패턴, 정산 기록)</li>
                                    <li>연장근로 및 근무 변경 요청·승인 이력</li>
                                    <li>푸시 알림 토큰 (FCM)</li>
                                </ul>
                            </div>

                            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/40 rounded-xl px-4 py-3">
                                <p className="font-medium text-blue-800 dark:text-blue-300 mb-1">🔒 비밀번호 미저장</p>
                                <p className="text-blue-700 dark:text-blue-400 text-xs">
                                    본 서비스는 Google OAuth 2.0을 통해 인증하며,
                                    비밀번호를 직접 저장하거나 관리하지 않습니다.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* 제2조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제2조 (개인정보의 이용 목적)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed">
                            <ul className="list-disc list-inside space-y-1 ml-2">
                                <li>서비스 이용자 식별 및 인증 (Google 로그인)</li>
                                <li>기관 사용 신청 처리 및 비영리 여부 검증</li>
                                <li>승인·반려 결과 안내 (이메일·카카오 알림톡으로 앱 링크 및 초대코드 발송)</li>
                                <li>근무표 관리 및 직원-사용자 계정 연동</li>
                                <li>연장근로·근무변경 요청 처리 및 알림 발송</li>
                                <li>서비스 운영 관련 공지 전달</li>
                            </ul>
                        </div>
                    </section>

                    {/* 제3조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제3조 (데이터 소유권 및 보존)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed space-y-3">
                            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/40 rounded-xl px-4 py-3">
                                <p className="font-medium text-green-800 dark:text-green-300 mb-2">🏢 데이터 소유</p>
                                <p className="text-green-700 dark:text-green-400 text-xs">
                                    서비스 내 모든 근무 데이터(근무표, 패턴, 직원 정보, 정산 기록 등)는 <strong>해당 기관의 소유</strong>입니다.
                                    기관 삭제 시 해당 기관의 모든 데이터가 완전히 삭제됩니다.
                                </p>
                            </div>

                            <div className="space-y-2">
                                <p className="font-medium text-surface-700 dark:text-surface-300">보존 기간</p>
                                <ul className="list-disc list-inside space-y-1 ml-2">
                                    <li>기관 삭제를 요청하지 않는 한 데이터는 유지됩니다.</li>
                                    <li>3년 초과 데이터는 자동 아카이빙 처리될 수 있습니다.</li>
                                    <li>증빙서류 이미지는 기관 승인 검증 목적으로 보관되며, 기관 삭제 시 함께 삭제됩니다.</li>
                                    <li>관련 법령에 따라 필요한 경우 일정 기간 보존할 수 있습니다.</li>
                                </ul>
                            </div>
                        </div>
                    </section>

                    {/* 제4조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제4조 (개인정보의 제3자 제공)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed space-y-2">
                            <p>서비스는 이용자의 개인정보를 제3자에게 제공하지 않습니다.</p>
                            <p>다만, 다음의 경우 예외로 합니다.</p>
                            <ul className="list-disc list-inside space-y-1 ml-2">
                                <li>법령에 의한 요청이 있는 경우</li>
                                <li>기관 신청 시 AI 기반 증빙서류 검증을 위해 Google AI(Gemini)에 이미지가 전송될 수 있습니다.</li>
                            </ul>
                        </div>
                    </section>

                    {/* 제5조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제5조 (개인정보의 파기)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed">
                            <ul className="list-disc list-inside space-y-1 ml-2">
                                <li>기관 삭제 시 해당 기관의 모든 사용자 정보, 직원 정보, 근무 데이터, 증빙서류가 완전히 삭제됩니다.</li>
                                <li>사용자가 기관을 탈퇴하면 해당 기관에서의 멤버 정보가 삭제됩니다.</li>
                            </ul>
                        </div>
                    </section>

                    {/* 제6조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제6조 (이용자의 권리)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed">
                            <ul className="list-disc list-inside space-y-1 ml-2">
                                <li>이용자는 자신의 개인정보 열람, 정정, 삭제를 요청할 수 있습니다.</li>
                                <li>기관관리자는 소속 직원의 정보를 관리할 수 있습니다.</li>
                                <li>개인정보 관련 문의는 서비스 내 피드백 기능을 통해 접수할 수 있습니다.</li>
                            </ul>
                        </div>
                    </section>

                    {/* 제7조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제7조 (개인정보 보호 조치)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed">
                            <ul className="list-disc list-inside space-y-1 ml-2">
                                <li>모든 데이터 전송은 HTTPS(SSL/TLS)로 암호화됩니다.</li>
                                <li>Firebase 보안 규칙을 통해 기관 간 데이터가 완전히 격리됩니다.</li>
                                <li>역할 기반 접근 제어(슈퍼관리자, 기관관리자, 직원)로 권한이 관리됩니다.</li>
                                <li>Google OAuth 2.0 인증으로 비밀번호 유출 위험이 없습니다.</li>
                                <li>선택적 앱 잠금(PIN) 기능으로 공유 기기 환경에서의 보안을 강화할 수 있습니다.</li>
                            </ul>
                        </div>
                    </section>

                    {/* 제8조 */}
                    <section className="space-y-3">
                        <h2 className="text-lg font-semibold text-surface-800 dark:text-surface-200">제8조 (데이터 저장 위치)</h2>
                        <div className="text-sm text-surface-600 dark:text-surface-400 leading-relaxed">
                            <ul className="list-disc list-inside space-y-1 ml-2">
                                <li>모든 데이터는 Google Firebase(Cloud Firestore, Firebase Storage) 인프라에 저장됩니다.</li>
                                <li>데이터 센터는 Google의 보안 기준에 따라 관리됩니다.</li>
                            </ul>
                        </div>
                    </section>

                    <div className="border-t border-surface-100 dark:border-surface-700 pt-4 text-center">
                        <p className="text-xs text-surface-400">본 개인정보 처리방침은 2026년 3월 1일부터 시행됩니다.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
