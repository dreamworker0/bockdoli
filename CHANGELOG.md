# 변경 이력

## 2026-12-10 — 의견에 운영자 답변을 보내고, 답변을 서식대로 보여 준다

사용자가 "개발자에게 의견남기기"로 보낸 의견은 운영자가 읽고 확인 표시만 할 수 있었고, 답할 길이 없었다. 차량운행일지의 '관리자 답변 마크다운 서식'을 옮기면서 답변 기능부터 만들었다.

- **사용자에게 보이는 변화**: 보낸 의견에 운영자가 답하면 **앱 알림(종 모양)·푸시·이메일**로 받는다. 답변의 굵게·목록·링크 같은 서식이 알림함과 이메일에서 그대로 보인다. 푸시는 서식 기호를 뺀 글자로 앞부분만 보인다. 의견 입력 칸은 그대로다(서식 단추 없음).
- **운영자 '의견 관리'**: 의견을 펼치면 질문이 서식대로 보이고, 아래에 답변 칸(서식 단추 줄 + [쓰기]/[미리보기], Ctrl+B/I/K, 5,000자)이 붙는다. 보낸 답변은 그 자리에 서식대로 남는다. 목록 요약·검색은 기호를 걷은 글자로 한다. '답변 완료' 필터를 더했고, 답변 완료는 미확인 배지에서 뺀다.
- **서버**: 새 Callable `sendFeedbackReply`(슈퍼관리자 전용, App Check 전역 강제) — 트랜잭션으로 답변을 한 번만 저장(`status: 'resolved'`, `reply`, `repliedAt`, `repliedBy`)하고, 앱 알림(`type: 'feedback_reply'`, 원문)·FCM 푸시(평문 80자)·Gmail 이메일(서식 HTML)을 보낸다.
- **작성자 uid**: 의견에 `authorUid`를 함께 저장한다(답변 알림 대상). `firestore.rules`는 본인 uid만 허용하고 답변 필드는 클라이언트가 쓰지 못하게 막는다. uid가 없는 예전 의견도 계속 받으며, 거기에 답하면 이메일로만 간다.
- **마크다운 해석기**: `shared/miniMarkdown.ts` 하나를 프론트(`src/lib/miniMarkdown.ts`)와 Functions(`functions/src/miniMarkdown.ts`)가 함께 쓴다. HTML은 해석하지 않고(문자열 → AST → React 요소, `dangerouslySetInnerHTML` 없음), 링크는 `http:`·`https:`·`mailto:`만 만들며, 이메일 HTML은 글자를 모두 이스케이프한다. 새 라이브러리는 없다.
- **Functions 빌드 경로**: `shared/`를 함께 컴파일하려고 `functions/tsconfig.json` `rootDir`를 `..`로, `main`을 `lib/functions/src/index.js`로 바꿨다. `firebase.json` 배포 제외 목록의 `src`를 `/src`로 좁혔다(그대로 두면 `lib/functions/src`까지 빠진다).
- ⚠️ **배포 후 확인**: 새 함수 `sendFeedbackReply`가 생기고 Functions 전체가 새 경로로 재배포된다. 머지 후 배포 로그에서 함수 15개가 모두 올라갔는지, 기관 신청·초대 코드 가입이 그대로 되는지 보고, 테스트 의견 하나에 답변을 보내 알림·이메일을 확인한다.

## 2026-12-08 — 기관 신청 시 휴대폰 번호 필수

승인·반려 결과(초대 코드)가 신청자 번호로 카카오 알림톡으로 가는데, 전화번호가 선택이라 비워 두거나 사무실 유선 번호를 적으면 알림톡을 받지 못했다.

- **신청 폼**: "전화번호"(선택) → "휴대폰 번호"(필수). 칸 아래에 "카카오톡을 쓰는 휴대폰 번호를 적어 주세요" 안내를 `aria-describedby`로 연결했고, 010·011·016~019로 시작하지 않는 번호는 제출 전에 막는다(`isMobilePhone`). 완료 화면에도 카카오톡 발송 번호를 보여 준다.
- **서버**: `submitOrgApplication`이 휴대폰 번호를 필수로 받고 같은 규칙으로 검증한다 — 이전 번들(PWA 캐시)이나 직접 호출로 빈 값·유선 번호를 보내면 `invalid-argument`로 거부한다.
- **개인정보 처리방침**: 기관 신청 시 수집 항목에서 "선택"을 빼고 휴대폰 번호의 용도(알림톡 발송)를 적었다.
- 이미 접수된 신청과 기관 설정의 연락처 수정(`AdminSettingsPage`)은 그대로다.

## 2026-12-07 — Node 24로 전환

Node 22 지원이 2027-04-30에 끝나고, Cloud Functions `nodejs22` 런타임은 2027-10-31에 폐지된다(이후 배포·수정 불가). 빌드·CI·배포·Functions 런타임을 모두 Node 24로 올렸다.

- **런타임**: `functions/package.json` `engines.node` `"22"` → `"24"` — 머지 후 배포에서 Functions 14개가 모두 `nodejs24`로 재배포된다. `@types/node`도 `^24.19.4`로 맞췄다.
- **CI·배포·미리보기**: 워크플로 `node-version: 24`, `.node-version` 24.
- **로컬 도구**: Node 버전 가드 훅(`.claude/hooks/node-guard.mjs`), 스킬·규칙 문서, `CLAUDE.md`·`README.md`·`CONTRIBUTING.md`를 24 기준으로 갱신.
- 2026-07 문서의 "Node 24는 Rollup 크래시" 제약은 Vite 8(Rolldown)에서 재현되지 않는다(Node 24.23.0으로 빌드·타입체크·린트·단위 테스트·Functions 컴파일 확인).
- ⚠️ **배포 후 확인**: Functions 재배포라 기관 신청·초대 코드 가입·푸시 알림·예약 함수(백업·공휴일 동기화) 동작을 확인한다. 롤백은 이 커밋을 되돌려 다시 배포하면 된다(`nodejs22`는 2027-10-31까지 배포 가능).

## 2026-10-07 — Callable App Check 강제 (P0 보안, 3/3단계 중 ②)

2026-07-12 App Check 롤아웃의 3단계 ②. 유효한 App Check 토큰이 없는 Callable 호출은 함수 본문 실행 전에 `unauthenticated`로 거부된다.

- **전역 강제**: `functions/src/globalOptions.ts`에서 `setGlobalOptions({ enforceAppCheck: true })` — 이후 추가되는 Callable도 자동 적용. onCall은 정의 시점에 전역 옵션을 읽으므로 이 모듈은 `index.ts`의 **첫 import**여야 한다. 대상: `joinOrganization`, `submitOrgApplication`, `manualAnalyzeDocument`, `sendOrgApprovalEmail`, `sendOrgRejectionNotice`.
- **리플레이 방지**(공개 진입점): `joinOrganization`·`submitOrgApplication`에 `consumeAppCheckToken: true`, 클라는 `httpsCallable(..., { limitedUseAppCheckTokens: true })`로 매 호출 1회용 토큰 사용. reCAPTCHA v3 일반 토큰은 약 1시간 재사용 가능해, 브라우저에서 토큰 하나를 빼내 스크립트로 익명 세션을 돌리며 신청을 반복하는 스팸을 막지 못했음.
- **거부 안내**: Callable `functions/unauthenticated`(=App Check 거부)를 일반 오류 대신 `APP_CHECK_FAILED_MESSAGE`(광고 차단 해제·다른 브라우저 안내)로 표시 — 초대 코드 가입·기관 신청 화면.
- **`sendAdminNotice` 삭제**: 클라 호출처가 없는 공개 Callable이라 강제 대신 제거. 전용 헬퍼 `sendPushToOrg`·`createInAppNotificationForOrg`도 함께 제거.
- **프리뷰 채널**: `preview.yml`에 `VITE_RECAPTCHA_SITE_KEY` 추가 — 없으면 프리뷰에서 App Check가 꺼진 채 운영 Callable·AI Logic을 호출해 거부된다. reCAPTCHA 키의 허용 도메인에 `bockdoli--*.web.app`(프리뷰) 포함 여부를 콘솔에서 확인할 것.
- **로컬 dev**: `.env`에 `VITE_RECAPTCHA_SITE_KEY`가 있고 디버그 토큰이 콘솔(App Check > 앱 > 디버그 토큰 관리)에 등록돼 있어야 Callable 호출이 통과한다.
- ⚠️ **배포 순서 (functions는 수동, CI는 Hosting만)**:
  1. PR 머지 → Hosting 자동 배포(1회용 토큰을 쓰는 새 번들). PWA 구 번들이 교체될 시간을 둔다 — 구 번들은 일반 토큰을 보내므로 `consumeAppCheckToken` 함수에서 두 번째 호출부터 거부될 수 있다.
  2. 삭제 함수 정리: `firebase functions:delete sendAdminNotice --region asia-northeast3 --force` (non-interactive 배포는 소스에 없는 함수 삭제를 거부하고 중단된다).
  3. `firebase deploy --only functions --non-interactive`.
  4. **스모크 테스트**: 기관 신청 1회 + 초대 코드 가입 1회 + 슈퍼관리자 재분석 1회. 2026-07-22 이후 Callable 실호출 로그가 없어 토큰 첨부를 사전에 로그로 검증하지 못했다. 토큰 소비는 함수 서비스 계정의 App Check 토큰 검증 권한이 필요하므로, 거부되면 함수 로그에서 원인을 먼저 확인할 것.
  - 롤백: `globalOptions.ts`의 `enforceAppCheck`를 `false`로, 두 함수의 `consumeAppCheckToken` 제거 후 functions 재배포.
- 남은 단계: ① 콘솔에서 Firestore·Storage 강제. Firebase AI Logic은 2026-11-02부터 Firebase가 자동 강제(별도 조치 불필요, 콘솔 App Check 지표만 확인).

## 2026-07-12 — 초대 코드 6자리로 조정

초대 코드 길이를 10 → 6자리로 되돌림(운영 판단 — 대상 규모상 6자리로 충분). **난수 방식은 CSPRNG 유지**(예측 가능한 `Math.random`으로 되돌린 것이 아님 — 그게 원래 취약점이었음). 혼동 문자(I/L/O/0/1) 제외 31문자셋 그대로라 6자리 조합은 약 8.9억.

- `INVITE_CODE_LENGTH` 6으로 (src/lib/constants.ts, functions/src/helpers.ts). 생성기·`joinOrganization` regex·InviteCodePage UI는 상수 기반이라 자동 반영.
- `firestore.rules`의 inviteCode 형식 검증 `{10}` → `{6}`, 테스트 동기화.
- ⚠️ **배포 순서**: functions → rules. 배포 후 superAdmin "초대 코드 전체 재발급"로 기존 코드를 6자리로 교체(10자리로 이미 발급된 코드가 있으면 새 규칙에서 거부되므로 재발급 필요).

## 2026-07-12 — App Check 클라이언트 통합 (P0 보안, 1/3단계)

Firebase App Check(reCAPTCHA v3) 클라이언트 통합. `VITE_RECAPTCHA_SITE_KEY` 미설정 시 완전 no-op이라 배포에 안전하며, 키 설정 후에도 **강제(enforce) 전까지는 모니터링만** 된다.

롤아웃 절차 (2·3단계는 수동):

1. **[완료] 클라이언트 통합** — `firebase.ts`에서 키 존재 시 `initializeAppCheck`(reCAPTCHA v3, 토큰 자동 갱신). 로컬 dev는 디버그 토큰 모드(콘솔 출력 토큰을 App Check > 디버그 토큰에 등록).
2. **콘솔 등록·모니터링**: Firebase 콘솔 > App Check > 웹 앱에 reCAPTCHA v3 등록 → 사이트 키를 로컬 `.env`와 GitHub Secrets(`VITE_RECAPTCHA_SITE_KEY`)에 추가 → main 재배포 → App Check 지표에서 "확인된 요청" 비율을 며칠간 관찰 (PWA 구 클라이언트가 새 번들로 교체될 시간 필요).
3. **강제 전환** (검증률 ~100% 확인 후): ① 콘솔에서 Firestore·Storage 강제 ② Callable에 `enforceAppCheck: true` 추가(joinOrganization·submitOrgApplication·manualAnalyzeDocument) 후 functions 배포. 강제 후 미검증 클라이언트(스크립트·구 번들)는 차단됨 — 기관 신청 스팸(익명 세션 순환) 방어가 완성되는 시점.

## 2026-07-11 — 초대 코드 암호학적 강화 (P0 보안)

기존 초대 코드는 `Math.random` 6자리(비암호학적·예측 가능)였음. CSPRNG 10자리(혼동 문자 I/L/O/0/1 제외 31문자셋)로 교체하고, 서버 검증 형식을 10자리로 고정.

- 클라이언트(`crypto.getRandomValues`)·서버(`node:crypto`) 생성기 모두 교체, `joinOrganization` 형식 regex를 `{10}`으로 강화.
- `firestore.rules`가 `inviteCode` 변경 시 10자리 형식을 강제.
- superAdmin 기관 관리에 "초대 코드 전체 재발급" 버튼(구 코드 일괄 교체).
- ⚠️ **배포 순서**: (1) Hosting(main 머지 자동) → (2) `firebase deploy --only functions:joinOrganization,functions:autoVerifyDocument` → (3) `firebase deploy --only firestore:rules` → (4) superAdmin에서 전체 재발급 1회 → (5) 각 기관에 새 코드 안내. functions 배포 시점부터 구 6자리 코드는 가입 불가(의도). 아직 미가입 신청자에게 발송된 이메일 코드도 무효화되므로 재안내 필요.
- 남은 후속(P1): 초대 코드 생성을 서버 Callable로 완전 이관(현재 클라 생성 + 규칙 형식검증만이라 admin이 예측 가능한 코드를 설정할 수 있는 잔여 위험). EmailJS 승인 이메일 템플릿의 "코드" 안내 문구가 자릿수를 명시하지 않는지 확인 필요.

## 2026-07-11 — 공휴일 전후 근무 자동조정 (Stage 7)

2026-07 점검에서 보류했던 Stage 7 구현. **정산 수치에는 영향 없음** (근무표 생성 시점의 코드 조정만 하며 `settlementCalc.ts` 등 정산 로직은 무변경).

- **팀별 공휴일 자동조정 설정** (`Team.holidayAdjust`, 팀 상세 페이지 카드):
  - `기본`: 현행과 동일 — 공휴일 당일 '주간에만' 근무 → 유급휴가(휴), 날짜별 최소 1명 보호. **미설정 팀 동작 불변.**
  - `사용자 정의`: 전일(-1)·당일(0)·익일(+1) × 원본코드→대체코드 규칙을 직접 정의. 규칙별 **최소 유지 인원(keepMin)** 지정 가능 — 그날 원본 근무자를 N명 남기고 초과분만 변환 (거주시설의 "공휴일 최소 인원 운영" 대응, 야간 근무 보호 수단).
  - `끄기`: 공휴일 조정 안 함.
- 사용자 정의 규칙 적용 순서: 당일 → 전일 → 익일. 셀당 최대 1회 변경, 연휴로 이어지는 날은 당일 규칙이 담당(전후일 규칙 미적용), 월 경계 밖 대상 무시, '주간에만' 최소 1명 보호는 모든 모드에서 유지.
- `adjustForHolidays`의 기존 미사용 `customRules` 파라미터를 `TeamHolidayAdjust`로 대체, `useRoster`의 월간·주기 생성 경로 모두 팀 설정 반영.

## 2026-07 — 코드 정비 및 정산 정확성 개선

몇 달 만에 재개한 전면 점검. 아래 순서로 진행했으며 각 단계는 테스트·타입체크·빌드 통과 후 커밋했습니다.

### ⚠️ 정산 결과가 바뀝니다 (급여 담당 확인 필요)
`settlementCalc.ts`의 연장근로·가산수당 계산이 매뉴얼(`docs/manual.pdf`)과 엑셀 원본에 맞게 수정되어, **기존과 정산 시수가 달라질 수 있습니다.** 주요 변경:
- **연장근로에 "1일 8시간 초과" 기준 복원** — 주 40시간 초과분만 보던 것을 `max(주40h 초과, 일8h 초과분의 주간합)`으로 (매뉴얼 p.10). 예: 12h 교대 주 3회(36h)는 이전엔 연장 0h로 계산됐으나 실제로는 12h.
- **휴일근로시간을 연장 산정에서 제외** (S1/S2 이중계상 방지).
- **유연근로제 월 법정근로시간**을 `(40/7)×역일수`로 (이전 `40×주수`는 과대 산정). `역일수` / `역일수-휴일수` 설정이 실제로 반영됨.
- **주휴일 휴일근로**는 상근직에만 적용 (교대직은 비번일이 주휴일).
- 야간근로시간에서 휴게시간 차감 (매뉴얼 p.26).

과거 월의 확정 정산을 재계산할 경우 값이 달라질 수 있으니 주의하세요.

### 버그 수정
- 빌드가 깨져 있던 문제 해결 (`patternTemplates.ts`의 잘못된 import 경로).
- 근무표 시간 가감 다이얼로그가 상태를 직접 변경해 저장 버튼이 안 뜨던 문제.
- 검증 규칙의 월 경계 처리 결함 및 부분주 허위 경고.
- CI 번들 크기 스텝의 잘못된 파일 참조.

### 신규 기능
- **패턴 품질 미리보기** (`patternQuality.ts`): 패턴 편집 시 직원별 예상 월 가산수당 시수(S1/S2/S3), 규칙 위반, 야간 균등도·주말 공평도, 조정 힌트를 실시간 표시.
- 검증 규칙 13 추가: 야간근무 후 이틀 휴식 권장 (INFO).

### 코드 품질
- **TypeScript strict 모드 전환** (오류 381 → 0). `tsconfig.json` `strict: true`.
- 대형 컴포넌트 분할: `aiPatternGenerator`(769줄) → `lib/aiPattern/` 패키지, `FormExport`/`TeamWizard`/`MonthlyRosterPage`/`EmployeeManager` 분할, 중복 AI 검증 로직 통합, `useUnifiedMembers` 훅 추출.
- 프로젝트 정비: 죽은 파일·중복 데이터 삭제, README를 실제 앱 문서로 재작성, git 저장소 초기화.

### 보류
- **공휴일 전후 근무 자동조정**: 시설마다 명절·휴관 처리가 달라 기본 규칙 합의 후 사용자 정의 방식으로 구현 예정.

### 환경 참고
- **Node 22.x 필수** (Node 24는 Rollup 빌드 실패).
