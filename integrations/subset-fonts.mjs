// @ts-check
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

/** 各字體實際用到的字重範圍，縮小可變字體的檔案。null 表示保留原本的軸 */
const WEIGHTS = {
  'line-seed-tw': null,
  'bodoni-moda': null,
  'hanken-grotesk': { min: 400, max: 700, default: 400 },
  'noto-sans-tc': { min: 400, max: 700, default: 400 },
};

/**
 * 建置完成後，把中文字體裁到只剩網站出現過的字。
 * 裁切後整頁（含圖片）約 0.7–1 MB，而且換頁後可沿用快取。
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

        const used = new Set([...Array(0x7e - 0x20 + 1)].map((_, i) => String.fromCharCode(0x20 + i)));
        for (const file of files.filter((f) => /\.(html|js)$/.test(f))) {
          for (const char of await readFile(file, 'utf8')) used.add(char);
        }
        const text = [...used].join('');

        let before = 0;
        let after = 0;
        let removed = 0;
        const dropped = new Set();
        await Promise.all(
          files
            .filter((f) => f.endsWith('.woff2'))
            .map(async (file) => {
              const family = Object.keys(WEIGHTS).find((name) => file.includes(name));
              if (!family) return;
              const { size } = await stat(file);
              before += size;
              const ranges = await unicodeRange(files, file);
              if (ranges && ![...used].some((c) => inRanges(c.codePointAt(0) ?? 0, ranges))) {
                dropped.add(file.split(/[\\/]/).pop());
                removed += 1;
                return rm(file);
              }
              const wght = WEIGHTS[/** @type {keyof typeof WEIGHTS} */ (family)];
              const output = await subsetFont(await readFile(file), text, {
                targetFormat: 'woff2',
                ...(wght && { variationAxes: { wght } }),
              });
              await writeFile(file, output);
              after += output.length;
            }),
        );

        // 已刪除的字體檔，連同 @font-face 一起移除
        for (const file of files.filter((f) => f.endsWith('.css'))) {
          const css = await readFile(file, 'utf8');
          const slim = css.replace(/@font-face\s*{[^}]*}/g, (rule) =>
            [...dropped].some((name) => rule.includes(name)) ? '' : rule,
          );
          if (slim !== css) await writeFile(file, slim);
        }
        logger.info(
          `${used.size} 個字元，${(before / 1048576).toFixed(1)} MB → ${(after / 1048576).toFixed(2)} MB，移除 ${removed} 個未使用的檔案`,
        );
      },
    },
  };
}

/** @type {Promise<Map<string, [number, number][]>> | undefined} */
let rangeMap;

/** @param {string[]} files @param {string} font */
async function unicodeRange(files, font) {
  rangeMap ??= (async () => {
    const map = new Map();
    for (const file of files.filter((f) => f.endsWith('.css'))) {
      for (const [rule] of (await readFile(file, 'utf8')).matchAll(/@font-face\s*{[^}]*}/g)) {
        const name = rule.match(/([^/()"']+\.woff2)/)?.[1];
        const range = rule.match(/unicode-range:\s*([^;}]+)/i)?.[1];
        if (name && range) map.set(name, parseRange(range));
      }
    }
    return map;
  })();
  return (await rangeMap).get(font.split(/[\\/]/).pop() ?? '');
}

/** 解析 U+4E00-4EFF、U+4E?? 等寫法 @param {string} value @returns {[number, number][]} */
function parseRange(value) {
  return value.split(',').map((part) => {
    const [from, to] = part.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(from.replace(/\?/g, '0'), 16), parseInt((to ?? from).replace(/\?/g, 'F'), 16)];
  });
}

/** @param {number} code @param {[number, number][]} ranges */
const inRanges = (code, ranges) => ranges.some(([a, b]) => code >= a && code <= b);
