// PostToolUse(Edit|Write) 훅: 파일 경로별 검증 절차 리마인더를 모델 컨텍스트에 주입.
// 새 리마인더는 REMINDERS 테이블에 [패턴, 메시지] 한 줄 추가로 등록한다 (프로세스는 1회만 뜬다).
const REMINDERS = [
    {
        // 정산(가산수당) 계산 관련 파일
        pattern: /src\/lib\/(settlementCalc|calculations|overtimeOptimizer|validators)\.ts$/i,
        message:
            '정산 관련 파일이 수정되었습니다. 커밋 전에 /verify-settlement 절차를 수행하세요: ' +
            '(1) Node 24로 vitest 실행, (2) docs/manual.pdf·docs/roster.xlsx 원본 수치와 대조, ' +
            '(3) 수치가 바뀌면 의도된 변경인지 확인 후 CHANGELOG.md에 기록.',
    },
    {
        // Firestore / Storage 보안 규칙
        pattern: /(^|\/)(firestore|storage)\.rules$/i,
        message:
            '보안 규칙 파일이 수정되었습니다. 배포 전에 반드시: ' +
            '(1) `firebase deploy --only firestore:rules --dry-run`으로 문법 검증, ' +
            '(2) 역할별 접근 시나리오 점검 — 해당 역할 정상 접근 / 타기관 사용자 차단 / 비로그인 차단, ' +
            '(3) organizationId 격리(belongsToMyOrg 등 헬퍼 재사용) 확인. ' +
            '규칙은 배포 즉시 모든 사용자에게 적용된다. 상세: .agent/rules/firestore-rules.md',
    },
];

let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
    let fp = '';
    try {
        const j = JSON.parse(input);
        fp = j?.tool_input?.file_path ?? j?.tool_response?.filePath ?? '';
    } catch {
        process.exit(0);
    }
    const norm = String(fp).replace(/\\/g, '/');
    const hit = REMINDERS.find((r) => r.pattern.test(norm));
    if (hit) {
        console.log(
            JSON.stringify({
                hookSpecificOutput: {
                    hookEventName: 'PostToolUse',
                    additionalContext: hit.message,
                },
            })
        );
    }
    process.exit(0);
});
