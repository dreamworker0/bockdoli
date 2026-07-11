// PostToolUse(Edit|Write) 훅: firestore.rules / storage.rules 수정 시 검증 절차 리마인더를 모델 컨텍스트에 주입.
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
    if (/(^|\/)(firestore|storage)\.rules$/.test(norm)) {
        console.log(
            JSON.stringify({
                hookSpecificOutput: {
                    hookEventName: 'PostToolUse',
                    additionalContext:
                        '보안 규칙 파일이 수정되었습니다. 배포 전에 반드시: ' +
                        '(1) `firebase deploy --only firestore:rules --dry-run`으로 문법 검증, ' +
                        '(2) 역할별 접근 시나리오 점검 — 해당 역할 정상 접근 / 타기관 사용자 차단 / 비로그인 차단, ' +
                        '(3) organizationId 격리(belongsToMyOrg 등 헬퍼 재사용) 확인. ' +
                        '규칙은 배포 즉시 모든 사용자에게 적용된다. 상세: .agent/rules/firestore-rules.md',
                },
            })
        );
    }
    process.exit(0);
});
