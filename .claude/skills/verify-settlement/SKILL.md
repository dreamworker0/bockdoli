---
name: verify-settlement
description: 정산(가산수당) 계산 결과를 원본 문서(docs/manual.pdf, roster.xlsx)와 대조 검증하는 절차. settlementCalc/calculations/overtimeOptimizer/validators 수정 시 필수.
---

# 정산 검증 절차

정산 관련 파일(`src/lib/settlementCalc.ts`, `calculations.ts`, `overtimeOptimizer.ts`, `validators.ts`)을 수정했다면 아래를 수행한다.

## 1. 단위 테스트

```powershell
fnm exec --using 22 -- npx.cmd vitest run
```

정산 관련 테스트만 빠르게 돌리려면 파일 경로를 인자로 지정한다(예: `vitest run src/__tests__/settlementCalc.test.ts` — 실제 테스트 파일명은 `src/__tests__/`에서 확인).

## 2. 기준 문서에서 공식 추출

- **`docs/manual.pdf`** — 수당 계산 공식의 원본. 텍스트 추출:
  ```powershell
  # poppler 설치됨
  pdftotext docs\manual.pdf - | Select-Object -First 100
  # 또는 python pypdf
  python -c "from pypdf import PdfReader; r=PdfReader('docs/manual.pdf'); print('\n'.join(p.extract_text() for p in r.pages[:5]))"
  ```
- **`docs/roster.xlsx`** — 실제 근무표 원본 수치 (python openpyxl 또는 `docs/extract_patterns.py` 참고)

## 3. 대조 항목

| 항목 | 확인 내용 |
|------|-----------|
| 연장근로 | **일 8시간 초과분** 기준 (주 단위 아님 — 2026-07에 일 기준으로 복원됨) |
| 휴일근로 | 휴일 가산과 연장 가산의 **이중계상 금지** |
| 야간근로 | 22:00~06:00 구간 산정 |
| 유연근무제 | **역일수(calendar days) 기준** 산정 |

## 4. 판정

- 수치가 기준 문서와 일치 → 통과.
- 불일치 → 먼저 `CHANGELOG.md`와 `docs/2026-07-01개선사항.md`에서 **의도된 변경**인지 확인한다. 2026-07 개편으로 과거 수치와 달라진 항목이 있다.
- 의도되지 않은 불일치면 버그 — 수정 후 1번부터 재검증.
- 새로 수치가 바뀌는 변경이면 `CHANGELOG.md`에 기록한다.
