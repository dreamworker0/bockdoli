/**
 * aiPattern/prompts.ts
 * AI 패턴 생성/피드백 프롬프트 빌더
 */
import referencePatterns from '../../data/patterns.json';
import type { AiPatternInput, AiPatternResult, PatternViolation, ReferencePattern } from './types';

// ========================
// 참고 패턴 필터링
// ========================
export function getReferenceExamples(teamSize: number): string {
    const matched = (referencePatterns as ReferencePattern[]).filter(p => p.teamSize === teamSize);
    if (matched.length === 0) return '';

    const examples = matched.map((p, idx) => {
        const shifts = p.shiftTypes
            .map(st => `${st.code}(${st.name}): ${st.start}~${st.end}, 실근로${st.workHours}h${st.nightHours ? `, 야간${st.nightHours}h` : ''}`)
            .join(' / ');
        const gridStr = p.grid
            .map((row, ri) => `  ${ri + 1}행: [${row.map(c => c || '비').join(', ')}]`)
            .join('\n');
        return `### 예시 ${idx + 1}: ${p.name}
근무종류: ${shifts}
패턴 (일~토):
${gridStr}
${p.notes ? `비고: ${p.notes}` : ''}`;
    }).join('\n\n');

    return `\n## 참고 패턴 (${teamSize}인조 ${matched.length}개)
아래는 ${teamSize}인조에 대한 실제 사용 중인 참고 패턴입니다. 이 예시들의 구조, 교대 규칙, 근무 배분 방식을 참고하여 요청 조건에 맞는 최적 패턴을 생성하세요.

${examples}\n`;
}

// ========================
// 패턴 생성 프롬프트
// ========================
export function buildPrompt(input: AiPatternInput): string {
    const hasExistingShifts = input.shiftTypes && input.shiftTypes.length > 0;
    const shiftInfo = hasExistingShifts
        ? input.shiftTypes!
            .map(st => `- ${st.code} (${st.name}): ${st.startTime}~${st.endTime}, 실근로 ${st.actualWorkHours}h, 야간 ${st.nightHours}h`)
            .join('\n')
        : '(없음 — 직군과 요청 조건에 맞는 최적의 근무종류를 직접 설계하세요)';

    const refExamples = getReferenceExamples(input.teamSize);

    return `당신은 한국 사회복지시설의 근무 패턴 전문가입니다.

다음 조건으로 최적의 교대 근무 패턴(공통형)을 생성하세요.
${!hasExistingShifts ? '\n**중요**: 근무종류가 아직 없으므로, 직군과 요청 조건에 맞는 근무종류를 먼저 설계한 뒤 패턴을 생성하세요.' : ''}

## 팀 정보
- 직원 수: ${input.teamSize}명
- 직군: ${input.jobType}
${input.staffNames && input.staffNames.length > 0 ? `- 직원 명단: ${input.staffNames.map((n, i) => `${i + 1}번 ${n}`).join(', ')}` : ''}

## 기존 근무종류
${shiftInfo}
- 비 (비번): 근무 없음
- 휴 (유급휴가): 8h 인정

## 법적 제약 (반드시 준수)
- **주 52시간 초과 절대 금지** (기본 40h + 연장 12h)
- **24시간 커버리지 필수**: 패턴의 매 열(요일)마다 주간 시간대(07:00~21:00) 근무자 ≥1명, 야간 시간대(21:00~07:00) 근무자 ≥1명이어야 합니다. 어떤 시간대에도 근무자가 0명인 열(요일)은 절대 허용하지 마세요. 주말·공휴일도 예외 없이 24시간 인력을 배치하세요.
- 6일 이상 연속근무 금지 (최소 주 1회 비번)
- **법정 휴게시간 반드시 충족**: 4시간 근무 시 30분, 8시간 시 1시간, 12시간 시 1.5시간, 16시간 시 2시간, 20시간 시 2.5시간 이상
- 야간근무(22:00~06:00) 직후 주간근무 연결 금지 (최소 비번 1일 삽입)
- 야간근로 최소화 권장
- 교대근무 특성상 특정 요일 고정 휴무 없이 패턴에 따라 비번 배정
${refExamples}
${input.constraints ? `## 추가 요청\n${input.constraints}\n\n**🚨 개인별 조건 처리 규칙 (최우선)**:\n- 특정 직원 이름이 언급되면 반드시 위 '직원 명단'에서 몇 번인지 확인하세요.\n- "OOO은(는) XX 근무" → 해당 직원을 XX 근무**만** 배정하고 나머지 날은 비번(비)으로 채우세요.\n- "OOO은(는) XX 근무만" → 위와 동일, XX 외 근무종류 절대 배정 금지.\n- 개인별 조건은 법적 제약(주 52시간, 연속 6일 금지 등)보다 우선합니다. 단, 개인 조건 적용 후에도 법적 제약을 최대한 준수하세요.\n- 개인 조건이 있는 직원의 빈자리는 다른 직원이 커버해야 하므로 전체 패턴을 재조정하세요.` : ''}

## 출력 형식
반드시 아래 JSON 형식으로만 응답하세요. 다른 텍스트는 포함하지 마세요.

### 조건이 실현 가능한 경우:
{
  "shiftTypes": [
    { "code": "주", "name": "주간근무", "startTime": "09:00", "endTime": "18:00", "breakHours": 1, "nightHours": 0 }
  ],
  "pattern": ["근무코드1", "근무코드2", ...],
  "fixedRows": [],
  "summary": {
    "name": "패턴 이름 (예: 3인 2교대 주야 순환)",
    "cycleDays": 21,
    "avgWeeklyHours": 40.0,
    "features": ["핵심 특징 1", "핵심 특징 2", "핵심 특징 3"],
    "caution": "주의사항이 있으면 한 줄로 작성, 없으면 이 필드 생략"
  }
}

### 조건이 수학적/물리적으로 불가능한 경우:
요청한 조건을 법적 제약과 인원 수로 동시에 만족하는 것이 수학적으로 불가능하다면, 억지로 패턴을 만들지 말고 아래 형식으로 응답하세요:
{
  "impossible": true,
  "reason": "왜 이 조건이 불가능한지 구체적으로 설명 (예: 6명으로 24시간 3교대 시 주말 1회 근무는 인원이 부족합니다)",
  "suggestion": "조건을 어떻게 수정하면 가능한지 대안 제시 (예: 주말 근무를 2회로 늘리거나, 인원을 8명으로 늘리세요)"
}

- shiftTypes: 이 패턴에서 사용하는 근무종류 목록. '비'(비번)와 '휴'(유급휴가)는 shiftTypes에 포함하지 마세요. startTime/endTime은 HH:mm 형식.
  - ⚠️ **code는 반드시 한글 1~2글자**여야 합니다. 예: 주, 야, 이, 만, 석, 조 등
  - ⚠️ **name도 순한글**로 작성하세요. 영어 병기 금지!
  - ✅ 올바른 예: "code": "주", "name": "주간근무" / "code": "야", "name": "야간근무" / "code": "이", "name": "이브닝근무"
  - ❌ 잘못된 예: "code": "D", "name": "조근(Early)" — 영어 코드, 영어 괄호 병기 모두 금지
- pattern: **1차원 배열**. 길이 = 직원 수(${input.teamSize}) × 주기일수(cycleDays).
  - 처음 cycleDays개 = 직원1의 일~토 근무, 다음 cycleDays개 = 직원2의 일~토 근무, ...
  - **핵심: 각 직원의 행은 서로 다른 시작점을 가져야 합니다!**
  - 같은 열(요일)에서 어떤 직원은 주간, 어떤 직원은 야간, 어떤 직원은 비번이어야 24시간 커버리지가 됩니다.
  - ❌ 나쁜 예: 전원이 같은 날 야간, 같은 날 비번 → 이건 교대가 아님
  - ✅ 좋은 예(3인 2교대, 7일 주기):
    1행: [주, 주, 야, 비, 비, 주, 주]
    2행: [야, 비, 비, 주, 주, 야, 비]
    3행: [비, 주, 주, 야, 야, 비, 주]
    → 매 열마다 주간 1명+, 야간 1명+ 보장됨
- 각 원소는 shiftTypes의 code 또는 '비', '휴' 중 하나입니다.
- **fixedRows**: 개인별 조건이 적용되어 고정 배정된 직원의 행 인덱스 배열 (0-based). 예: 직원1에 개인 조건이 적용되면 fixedRows=[0]. 개인 조건이 없으면 빈 배열 []. 이 행의 직원은 근무표에서 순환하지 않고 항상 자기 패턴만 반복합니다.
- summary: 패턴에 대한 구조화된 요약 정보. name은 간결한 패턴 이름, cycleDays는 주기 일수, avgWeeklyHours는 1인당 주 평균 실근로시간, features는 핵심 특징 2~3개(각 20자 이내), caution은 법적 주의사항(선택).`;
}

// ========================
// 피드백 프롬프트 빌더
// ========================
export function buildFeedbackPrompt(
    input: AiPatternInput,
    previousResult: AiPatternResult,
    violations: PatternViolation[],
): string {
    const violationText = violations
        .map((v, i) => `${i + 1}. [${v.type === 'error' ? '오류' : '경고'}] ${v.message}`)
        .join('\n');

    const prevPatternStr = JSON.stringify({
        shiftTypes: previousResult.generatedShiftTypes,
        pattern: previousResult.pattern,
    }, null, 2);

    return `당신은 한국 사회복지시설의 근무 패턴 전문가입니다.

이전에 생성한 패턴에 아래와 같은 문제가 발견되었습니다. 모든 문제를 수정하여 개선된 패턴을 생성하세요.

## 팀 정보
- 직원 수: ${input.teamSize}명
- 직군: ${input.jobType}
${input.staffNames && input.staffNames.length > 0 ? `- 직원 명단: ${input.staffNames.map((n, i) => `${i + 1}번 ${n}`).join(', ')}` : ''}

## 이전 생성 결과
${prevPatternStr}

## 발견된 문제점 (반드시 모두 수정)
${violationText}

## 법적 제약 (반드시 준수)
- **주 52시간 초과 절대 금지** (기본 40h + 연장 12h)
- **24시간 커버리지 필수**: 매 열(요일)마다 주간 근무자 ≥1명, 야간 근무자 ≥1명
- 6일 이상 연속근무 금지
- 야간근무 직후 주간근무 연결 금지
- 법정 휴게시간 충족
${input.constraints ? `\n## 추가 요청 (이것도 반드시 반영)\n${input.constraints}\n\n**🚨 개인별 조건 처리 규칙 (최우선)**:\n- "OOO은(는) XX 근무" → 해당 직원을 XX 근무**만** 배정, 나머지는 비번.\n- 개인별 조건은 법적 제약보다 우선 적용. 단, 이후 법적 제약도 최대한 준수.\n- 개인 조건 적용 직원의 빈자리를 다른 직원이 커버하도록 전체 패턴 재조정.` : ''}

## 출력 형식
반드시 아래 JSON 형식으로만 응답하세요. 다른 텍스트는 포함하지 마세요.

{
  "shiftTypes": [
    { "code": "주", "name": "주간근무", "startTime": "09:00", "endTime": "18:00", "breakHours": 1, "nightHours": 0 }
  ],
  "pattern": ["근무코드1", "근무코드2", ...],
  "fixedRows": [],
  "summary": {
    "name": "패턴 이름",
    "cycleDays": 21,
    "avgWeeklyHours": 40.0,
    "features": ["특징1", "특징2"],
    "caution": "주의사항 (선택)"
  }
}

- pattern: 1차원 배열, 길이 = 직원 수(${input.teamSize}) × 주기일수(cycleDays).
- **교대 패턴 핵심**: 같은 열(요일)에 전원이 같은 근무를 하면 교대가 아닙니다! 매 열마다 주간 ≥1명, 야간 ≥1명이 배치되도록 직원별 행을 서로 다른 시작점으로 구성하세요.
- 이전 결과를 기반으로 문제점만 수정하세요. 구조를 완전히 바꾸지 말고, 위반 사항을 해결하는 최소한의 변경을 하세요.`;
}
