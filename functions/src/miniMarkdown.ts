/**
 * 작은 마크다운 해석기 — shared/miniMarkdown.ts에서 다시 내보낸다.
 * 의견 답변 이메일·푸시가 앱 화면과 같은 규칙으로 해석하도록 원본을 하나만 둔다.
 * (tsconfig rootDir가 ".."라 shared/도 함께 컴파일되어 lib/shared/로 나간다)
 */
export { renderMarkdownEmailHtml, markdownToPlainText, escapeHtml } from "../../shared/miniMarkdown";
