# 복돌이 매뉴얼(roster_manual.md) 적용 계획서

> **목표**: `prepare/roster_manual.md`에 정리된 매뉴얼 기능들을 현재 웹앱에 적용하기 위한 gap 분석 및 개선 계획

## 현황 분석: 이미 구현된 항목 ✅

코드 분석 결과, **매뉴얼의 대부분 핵심 기능이 이미 구현**되어 있습니다:

| # | 매뉴얼 항목 | 구현 파일 | 상태 |
|---|------------|-----------|------|
| 1 | 월간 근무표 자동생성 (MOD 순환) | `rosterGenerator.js` | ✅ 완료 |
| 2 | 공통형/개별형 패턴 | `rosterGenerator.js`, `PatternEditor.jsx` | ✅ 완료 |
| 3 | 근무종류 정의 (출퇴근/휴게/야간) | `calculations.js`, `ShiftTypeManager.jsx` | ✅ 완료 |
| 4 | 법정휴게시간 자동계산 | `calculations.js` (`calculateLegalBreak`) | ✅ 완료 |
| 5 | 야간근로 자동계산 (22~06시) | `calculations.js` (`calculateNightWorkHours`) | ✅ 완료 |
| 6 | 연장근로 정산 (일반: 주40h/일8h 비교) | `calculations.js` (`calculateWeeklyOvertime`) | ✅ 완료 |
| 7 | 유연근로시간제 연장근로 | `settlementCalc.js` (`calculateFlexibleOvertime`) | ✅ 완료 |
| 8 | 6~7일차 연장근로 특수 로직 | `settlementCalc.js` (`calculateExtendedWeekOvertime`) | ✅ 완료 |
| 9 | 휴일근로 분류 (8h 이내/초과) | `settlementCalc.js` (`classifyHolidayWork`) | ✅ 완료 |
| 10 | 가산수당 계산 (s1, s2, s3) | `calculations.js` (`calculatePremiumPay`) | ✅ 완료 |
| 11 | 월간 정산 메인 함수 | `settlementCalc.js` (`calculateMonthlySettlement`) | ✅ 완료 |
| 12 | 이월 합산 | `settlementCalc.js` (`applyCarryOver`) | ✅ 완료 |
| 13 | 12가지 검증/경고 규칙 | `validators.js` | ✅ 완료 |
| 14 | 5종 서식 데이터 생성 | `formGenerator.js` (Form1~5) | ✅ 완료 |
| 15 | 서식 PDF/엑셀 출력 | `FormExport.jsx`, `pdfExport.js`, `excelExport.js` | ✅ 완료 |
| 16 | 〈표2〉 실제 종료시각 | `formGenerator.js` (`actualEndTime` 파라미터) | ✅ 완료 |
| 17 | 공휴일 DB + API 연동 | `holidayApi.js`, `HolidayManager.jsx` | ✅ 완료 |
| 18 | 설정 옵션 7종 | `constants.js`, `SettlementSettings.jsx`, `TeamSettings.jsx` | ✅ 완료 |
| 19 | 일일근로시간 수동 가감 | `DailyWorkHoursTable.jsx` | ✅ 완료 |
| 20 | 수정 이력/원본 백업 | `ChangeHistory.jsx` | ✅ 완료 |

---

## 미구현 / 개선 필요 항목 🔧

분석 결과, 아래 **5개 영역에서 매뉴얼과의 차이**가 발견되었습니다:

---

### 1. 법정근로시간 계산방식 용어 불일치

**매뉴얼**: "역일수" / "역일수-휴일수"  
**현재 코드**: "고정 209시간" / "달력 기준"

#### [MODIFY] [constants.js](file:///d:/apps/복돌이2/src/lib/constants.js)

`LEGAL_HOURS_CALC_METHODS`의 값을 매뉴얼 용어로 변경:

```diff
 export const LEGAL_HOURS_CALC_METHODS = {
-    FIXED_209: '고정 209시간',
-    CALENDAR_BASED: '달력 기준',
+    CALENDAR_DAYS: '역일수',
+    CALENDAR_MINUS_HOLIDAYS: '역일수-휴일수',
 };
```

> [!IMPORTANT]
> 이 변경은 기존 Firestore에 저장된 설정값과 호환성 문제를 일으킬 수 있습니다.  
> 마이그레이션 또는 폴백 로직 검토가 필요합니다.

#### [MODIFY] [settlementCalc.js](file:///d:/apps/복돌이2/src/lib/settlementCalc.js)

`calculateLegalMonthlyHours` 함수에서:
- `역일수` 방식: `40/7 × 해당월 일수` (현재 `달력 기준`과 동일)
- `역일수-휴일수` 방식: `40/7 × (해당월 일수 - 휴일수)` — **새로 추가 필요**

현재 코드에 "역일수-휴일수" 방식이 구현되어 있는지 확인 후, 미구현이면 추가.

#### [MODIFY] [SettlementSettings.jsx](file:///d:/apps/복돌이2/src/components/SettlementSettings.jsx)

UI 레이블을 매뉴얼 용어로 업데이트.

---

### 2. 야간근로시간 계산에서 휴게시간 배분 정밀도

**매뉴얼 비고**: "야간 휴게 5시간 중 4시간만 22:00~6:00에", "야간 휴게시간이 22:00 이전 또는 6:00 이후에 있습니다"

현재 `calculateNightWorkHours`는 **휴게시간 전체를 야간시간에서 차감**합니다.  
그러나 매뉴얼에 따르면 휴게시간의 야간 배분 비율이 패턴마다 다를 수 있습니다.

#### [MODIFY] [calculations.js](file:///d:/apps/복돌이2/src/lib/calculations.js)

`calculateNightWorkHours` 함수에 **야간시간대 휴게 비율** 파라미터 추가:

```diff
-export function calculateNightWorkHours(startHour, endHour, breakHours, overnight = false)
+export function calculateNightWorkHours(startHour, endHour, breakHours, overnight = false, nightBreakHours = null)
```

- `nightBreakHours`가 지정되면 해당 값을 야간시간에서 차감
- 미지정이면 기존 로직 유지 (전체 break 차감)

> [!NOTE]
> 이미 `computeShiftType`에서 `nightHours`가 명시적으로 지정된 경우 그 값을 사용하는 로직이 있어서, patterns.js의 프리셋 데이터에 `nightHours`를 직접 지정하는 방식으로도 대응 가능합니다. 이 경우 `calculateNightWorkHours` 수정 없이 데이터만 정확히 맞추면 됩니다.

---

### 3. 유급휴가(휴) 근무종류의 표준화

**매뉴얼**: 유급휴가는 표기='휴', 실근로=8h로 별도 처리

현재 코드에서는 근무종류표에 '휴' 코드가 있지만, 정산 시 유급휴가 산입 여부에 따른 처리가 `settlementCalc.js`에 구현되어 있는지 확인 필요.

#### [MODIFY] [settlementCalc.js](file:///d:/apps/복돌이2/src/lib/settlementCalc.js)

`calculateMonthlySettlement` 내에서:
- `paidLeaveInclusion = true`일 때: '휴' 코드의 8시간을 주간 근로시간에 **포함**
- `paidLeaveInclusion = false`일 때: '휴' 코드의 시간을 근로시간에서 **제외**

현재 구현을 확인하고, 필요시 보강.

---

### 4. 패턴 편집 시 가산수당 미리보기 / 최적화 가이드

**매뉴얼 비고사항들**:
- "근무 6회인 행에서 '주' 하나를 빼면 가산수당 시수가 줄어듦"
- "40시간 미만인 행에 근무를 추가해도 가산수당 변동 없음"
- "조조만야 패턴을 그대로 돌리면 가산수당이 과다해짐"

현재 `PatternEditor.jsx`에는 검증/경고가 실시간으로 표시되지만, **가산수당 예측값**이나 **최적화 제안**은 없습니다.

#### [MODIFY] [PatternEditor.jsx](file:///d:/apps/복돌이2/src/components/PatternEditor.jsx)

패턴 편집기 하단에 **가산수당 예측 패널** 추가:
- 현재 패턴의 1주 기준 가산수당 예측값 (s3) 표시
- 직원별 예상 연장/야간/휴일 시수 요약
- 최적화 제안 메시지 (40h 미만 직원에 근무 추가 권장, 6회 초과 직원에서 근무 제거 권장 등)

---

### 5. 주말운영 단축/휴무 시설 대응

**매뉴얼**: 공휴일 전날 야간근무 없음, 공휴일 다음날 '종(종일)' 대체 등 특수 처리

현재 프로그램은 공휴일을 휴일근로 판정에만 사용하며, **공휴일 전후 근무 자동 조정** 기능은 없습니다. 이는 수동으로 월간 근무표에서 변경하는 방식으로 대응 가능하지만, 자동화하면 편리합니다.

> [!WARNING]
> 이 기능은 복잡도가 높고, 시설별 운영 방식이 다양하므로 **우선순위가 낮습니다**.  
> 현재는 수동 변경으로 대응하고, 향후 요구 시 구현하는 것을 권장합니다.

---

## 우선순위 및 작업 순서

| 순위 | 항목 | 난이도 | 영향 범위 |
|------|------|--------|-----------|
| 🔴 **1** | 법정근로시간 계산방식 용어 통일 | 낮음 | `constants.js`, `settlementCalc.js`, `SettlementSettings.jsx` |
| 🟡 **2** | 유급휴가 산입 로직 검증/보강 | 중간 | `settlementCalc.js` |
| 🟡 **3** | 야간휴게 배분 정밀도 (데이터 확인) | 낮음 | `calculations.js` 또는 데이터만 |
| 🔵 **4** | 패턴 편집기 가산수당 미리보기 | 중간 | `PatternEditor.jsx` (UI 추가) |
| ⚪ **5** | 주말단축/공휴일 전후 자동 조정 | 높음 | 보류 → 수동 대응 |

---

## Verification Plan

### 수동 검증 (브라우저 테스트)

1. **법정근로시간 용어 변경 후**:
   - 정산 설정 화면에서 "역일수" / "역일수-휴일수" 옵션이 표시되는지 확인
   - 유연근로시간제 선택 시 각 방식으로 계산 결과가 달라지는지 확인

2. **유급휴가 산입 검증**:
   - '휴' 코드를 포함한 근무표에서 `유급휴가 산입 = 예/아니오` 변경 시 연장근로 결과 비교
   
3. **가산수당 미리보기 (구현 시)**:
   - 패턴 편집기에서 패턴 수정 시 가산수당 예측값이 실시간 업데이트되는지 확인
   - 6회 초과 직원에 대한 최적화 제안 메시지 표시 확인
