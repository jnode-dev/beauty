// @ts-check
import { createHash } from 'node:crypto';
import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

/** 標題字體只留標題用到的字，其他字體留全站用到的字 */
const TITLE_FONT = 'line-seed-tw';
/** 瀏覽器即時產生的字（日期格式），不會出現在建置結果裡 */
const RUNTIME = '年月日週一二三四五六';
const FONTS = [TITLE_FONT, 'NotoSansTC', 'hanken-grotesk', 'bodoni-moda'];

/**
 * 建置完成後，把字體裁到只剩網站出現過的字並轉成 woff2（約 18 MB → 0.4 MB），並依內容重新命名。
 * 改文案後字體檔名會跟著變，訪客就不會沿用缺字的舊快取。
 * 後端回傳或使用者輸入的字如果不在裡面，會改用系統字體顯示。
 */
export default function subsetFonts() {
  return {
    name: 'subset-fonts',
    hooks: {
      /** @param {{ dir: URL, logger: { info: (m: string) => void } }} options */
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const files = (await readdir(root, { recursive: true })).map((f) => join(root, f));
        const ascii = String.fromCharCode(...Array.from({ length: 95 }, (_, i) => 0x20 + i));

        const all = new Set(ascii + RUNTIME);
        const titles = new Set(ascii + RUNTIME);
        for (const file of files.filter((f) => /\.(html|js)$/.test(f))) {
          const source = await readFile(file, 'utf8');
          add(all, source);
          add(titles, file.endsWith('.js') ? source : titleText(source));
        }

        let before = 0;
        let after = 0;
        /** @type {[string, string][]} */
        const renamed = [];
        await Promise.all(
          files
            .filter((f) => /\.(woff2|ttf)$/.test(f))
            .map(async (file) => {
              const name = basename(file);
              const font = FONTS.find((f) => name.startsWith(f));
              if (!font) return;
              const input = await readFile(file);
              const text = [...(font === TITLE_FONT ? titles : all)].join('');
              const output = await subsetFont(input, text, { targetFormat: 'woff2' });
              const hash = createHash('sha256').update(output).digest('hex').slice(0, 8);
              const next = name.replace(/\.[\w-]+\.(woff2|ttf)$/, `.${hash}.woff2`);
              await writeFile(file, output);
              await rename(file, join(file, '..', next));
              renamed.push([name, next]);
              before += input.length;
              after += output.length;
            }),
        );

        for (const file of files.filter((f) => /\.(html|css)$/.test(f))) {
          const source = await readFile(file, 'utf8');
          const updated = renamed.reduce((s, [from, to]) => s.replaceAll(from, to), source);
          if (updated !== source) await writeFile(file, updated);
        }
        logger.info(
          `${renamed.length} 個字體檔，全站 ${all.size} 字、標題 ${titles.size} 字，` +
            `${(before / 1048576).toFixed(1)} MB → ${Math.round(after / 1024)} KB`,
        );
      },
    },
  };
}

/** @param {Set<string>} set @param {string} text */
function add(set, text) {
  for (const char of text) set.add(char);
}

const VOID = /^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;

/** 取出會用標題字體的文字：h1–h3，以及 class 有 font-display、num、price 的元素 @param {string} html */
function titleText(html) {
  /** @type {boolean[]} */
  const stack = [];
  let out = '';
  for (const [token, close, tag, attrs] of html.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|[^>"])*)>|<!--[\s\S]*?-->|[^<]+/gi)) {
    if (!tag) {
      if (stack.at(-1)) out += token;
    } else if (close) {
      stack.pop();
    } else if (!VOID.test(tag) && !attrs.endsWith('/')) {
      const own = /^h[1-3]$/.test(tag) || /class="(?:[^"]*\s)?(?:font-display|num|price)[\s"]/.test(attrs);
      stack.push(own || stack.at(-1) === true);
    }
  }
  return out;
}
