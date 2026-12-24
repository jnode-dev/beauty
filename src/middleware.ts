import { defineMiddleware } from 'astro:middleware';

/**
 * 中文斷行：瀏覽器預設會在任兩個字之間換行，容易把「裝潢」「小時」拆開。
 * 這裡先分詞並在詞界插入 <wbr>，搭配 global.css 的 word-break: keep-all，
 * 就只會在詞與詞之間換行。開發與建置時都會套用。
 */
const segmenter = new Intl.Segmenter('zh-Hant', { granularity: 'word' });
const HAN = /\p{Script=Han}/u;
/** 不放在行首的字：跟著前一個詞 */
const SUFFIX = new Set('的了嗎呢吧著過們裡上下中後時就都也間個次片天位瓶款份種月年'.split(''));
/** 不放在行尾的字：跟著後一個詞 */
const PREFIX = new Set('不也都就很再和與或在把讓先每這那一從到被給用想有是要可能會還只更'.split(''));
const SKIP = /^(?:script|style|svg|title|textarea|option|noscript)$/i;

function wrapText(text: string): string {
  const joined = text.replace(/(\d) (?=\p{Script=Han})/gu, '$1\u00a0');
  let out = '';
  let prev = '';
  for (const { segment } of segmenter.segment(joined)) {
    const boundary = HAN.test(prev.at(-1) ?? '') && HAN.test(segment[0]);
    if (boundary && !SUFFIX.has(segment) && !PREFIX.has(prev)) out += '<wbr>';
    out += segment;
    prev = segment;
  }
  return out;
}

export function phraseBreaks(html: string): string {
  const start = html.indexOf('<body');
  if (start < 0) return html;
  let skip = '';
  const body = html.slice(start).replace(/<(\/?)([a-z][\w-]*)\b[^>]*>|<!--[\s\S]*?-->|[^<]+/gi, (token, close, tag) => {
    if (tag) {
      if (skip) {
        if (close && tag.toLowerCase() === skip) skip = '';
      } else if (!close && SKIP.test(tag) && !token.endsWith('/>')) skip = tag.toLowerCase();
      return token;
    }
    return skip || token.startsWith('<') || !HAN.test(token) ? token : wrapText(token);
  });
  return html.slice(0, start) + body;
}

export const onRequest = defineMiddleware(async (_, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  return new Response(phraseBreaks(await response.text()), response);
});
