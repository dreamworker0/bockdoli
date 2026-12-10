import { describe, it, expect } from 'vitest';
import { parseMarkdown, parseInline, markdownToPlainText, isSafeHref } from '../../lib/miniMarkdown';
import { renderMarkdownEmailHtml } from '../../../shared/miniMarkdown';

/**
 * 의견(feedbacks) 질문·답변용 작은 마크다운 해석기(shared/miniMarkdown.ts).
 * 운영자 화면·알림함·이메일·푸시가 모두 이 해석을 쓰므로 규칙을 여기서 고정한다.
 */
describe('parseInline', () => {
    it('굵게·기울임·코드·링크를 읽는다', () => {
        expect(parseInline('**굵게** *기울임* `코드` [안내](https://a.kr)')).toEqual([
            { type: 'strong', children: [{ type: 'text', text: '굵게' }] },
            { type: 'text', text: ' ' },
            { type: 'em', children: [{ type: 'text', text: '기울임' }] },
            { type: 'text', text: ' ' },
            { type: 'code', text: '코드' },
            { type: 'text', text: ' ' },
            { type: 'link', href: 'https://a.kr', children: [{ type: 'text', text: '안내' }] },
        ]);
    });

    it('맨 주소를 링크로 만들고 끝의 문장부호는 뺀다', () => {
        expect(parseInline('주소는 https://a.kr/x. 입니다')).toEqual([
            { type: 'text', text: '주소는 ' },
            { type: 'link', href: 'https://a.kr/x', children: [{ type: 'text', text: 'https://a.kr/x' }] },
            { type: 'text', text: '. 입니다' },
        ]);
    });

    it('javascript: 주소는 링크로 만들지 않는다', () => {
        const nodes = parseInline('[누르기](javascript:alert(1))');
        expect(nodes.some(n => n.type === 'link')).toBe(false);
        expect(nodes.map(n => (n.type === 'text' ? n.text : '')).join('')).toContain('javascript:alert');
    });

    it('짝이 없는 별표·공백 붙은 별표는 글자 그대로', () => {
        expect(parseInline('2 * 3 = 6, **미완')).toEqual([{ type: 'text', text: '2 * 3 = 6, **미완' }]);
    });

    it('HTML 태그는 해석하지 않고 글자로 둔다', () => {
        expect(parseInline('<b>굵게</b> <a href="https://a.kr">x</a>')).toEqual([
            { type: 'text', text: '<b>굵게</b> <a href="' },
            { type: 'link', href: 'https://a.kr', children: [{ type: 'text', text: 'https://a.kr' }] },
            { type: 'text', text: '">x</a>' },
        ]);
    });

    it('data:·file: 같은 주소도 링크로 만들지 않는다, mailto는 만든다', () => {
        expect(parseInline('[x](data:text/html,1)').some(n => n.type === 'link')).toBe(false);
        expect(parseInline('[x](file:///c:/a)').some(n => n.type === 'link')).toBe(false);
        expect(parseInline('[메일](mailto:a@b.kr)')).toEqual([
            { type: 'link', href: 'mailto:a@b.kr', children: [{ type: 'text', text: '메일' }] },
        ]);
        expect(isSafeHref('JavaScript:alert(1)')).toBe(false);
        expect(isSafeHref(' https://a.kr')).toBe(true);
    });

    it('굵게 안의 링크도 읽는다', () => {
        expect(parseInline('**https://a.kr 참고**')).toEqual([
            {
                type: 'strong',
                children: [
                    { type: 'link', href: 'https://a.kr', children: [{ type: 'text', text: 'https://a.kr' }] },
                    { type: 'text', text: ' 참고' },
                ],
            },
        ]);
    });
});

describe('parseMarkdown', () => {
    it('문단 안의 줄바꿈을 살린다 — 지금까지 답변이 줄바꿈 그대로 보였다', () => {
        expect(parseMarkdown(['첫 줄', '둘째 줄', '', '새 문단'].join('\n'))).toEqual([
            { type: 'paragraph', lines: [[{ type: 'text', text: '첫 줄' }], [{ type: 'text', text: '둘째 줄' }]] },
            { type: 'paragraph', lines: [[{ type: 'text', text: '새 문단' }]] },
        ]);
    });

    it('제목·목록·번호 목록·인용·구분선을 읽는다', () => {
        const blocks = parseMarkdown(['# 안내', '- 하나', '* 둘', '', '3. 셋', '4) 넷', '> 인용', '---'].join('\n'));
        expect(blocks.map(b => b.type)).toEqual(['heading', 'list', 'list', 'quote', 'hr']);
        expect(blocks[1]).toMatchObject({ ordered: false, items: [[{ text: '하나' }], [{ text: '둘' }]] });
        expect(blocks[2]).toMatchObject({ ordered: true, start: 3 });
    });

    it('제목은 1~3단계만, #이 넷이면 문단', () => {
        expect(parseMarkdown(['# 하나', '## 둘', '### 셋', '#### 넷'].join('\n'))).toEqual([
            { type: 'heading', level: 1, children: [{ type: 'text', text: '하나' }] },
            { type: 'heading', level: 2, children: [{ type: 'text', text: '둘' }] },
            { type: 'heading', level: 3, children: [{ type: 'text', text: '셋' }] },
            { type: 'paragraph', lines: [[{ type: 'text', text: '#### 넷' }]] },
        ]);
    });

    it('이어진 목록 줄은 한 목록, 빈 줄이 여러 개여도 빈 블록을 만들지 않는다', () => {
        const blocks = parseMarkdown(['- 가', '- 나', '- 다', '', '', '', '끝'].join('\n'));
        expect(blocks).toHaveLength(2);
        expect(blocks[0]).toMatchObject({ type: 'list', ordered: false });
        expect((blocks[0] as { items: unknown[] }).items).toHaveLength(3);
    });

    it('번호 목록은 시작 번호를 지킨다', () => {
        expect(parseMarkdown(['5. 다섯', '6. 여섯'].join('\n'))[0]).toMatchObject({ type: 'list', ordered: true, start: 5 });
    });

    it('여러 줄 인용은 한 블록', () => {
        expect(parseMarkdown(['> 첫', '> 둘'].join('\n'))).toEqual([
            { type: 'quote', lines: [[{ type: 'text', text: '첫' }], [{ type: 'text', text: '둘' }]] },
        ]);
    });

    it('줄 앞 굵게(**)는 목록이 아니다', () => {
        expect(parseMarkdown('**중요** 내용')[0].type).toBe('paragraph');
    });

    it('윈도우 줄바꿈(CRLF)도 같은 결과', () => {
        expect(parseMarkdown('가\r\n나')).toEqual(parseMarkdown('가\n나'));
    });

    it('빈 글은 빈 목록', () => {
        expect(parseMarkdown('')).toEqual([]);
    });
});

describe('markdownToPlainText', () => {
    it('기호를 걷고 목록은 •·번호로 남긴다', () => {
        expect(markdownToPlainText(['# 제목', '**굵게** [안내](https://a.kr)', '- 하나', '1. 첫째'].join('\n')))
            .toBe(['제목', '굵게 안내', '• 하나', '1. 첫째'].join('\n'));
    });

    it('맨 주소 링크는 주소를, 코드는 글자를 남기고 구분선은 지운다', () => {
        expect(markdownToPlainText(['`npm` https://a.kr', '---', '> 인용'].join('\n')))
            .toBe(['npm https://a.kr', '인용'].join('\n'));
    });

    it('기호 없이 쓴 글은 그대로', () => {
        expect(markdownToPlainText('그냥 쓴 글\n둘째 줄')).toBe('그냥 쓴 글\n둘째 줄');
    });
});

describe('renderMarkdownEmailHtml', () => {
    it('서식을 HTML로, 글자는 이스케이프해서 넣는다', () => {
        const html = renderMarkdownEmailHtml(['**<b>굵게</b>**', '- <script>x</script>'].join('\n'));
        expect(html).toContain('<strong>&lt;b&gt;굵게&lt;/b&gt;</strong>');
        expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
        expect(html).not.toContain('<script>');
        expect(html).toContain('<ul');
    });

    it('번호 목록 시작값과 구분선', () => {
        const html = renderMarkdownEmailHtml(['3. 셋', '---'].join('\n'));
        expect(html).toContain('<ol start="3"');
        expect(html).toContain('<hr');
    });

    it('위험한 링크는 a 태그가 되지 않는다', () => {
        const html = renderMarkdownEmailHtml('[x](javascript:alert(1))');
        expect(html).not.toContain('<a ');
        expect(html).toContain('[x](javascript:alert(1))');
    });

    it('링크 주소의 따옴표도 이스케이프한다', () => {
        expect(renderMarkdownEmailHtml('[a](https://a.kr/?q="x")')).toContain('href="https://a.kr/?q=&quot;x&quot;"');
    });
});
