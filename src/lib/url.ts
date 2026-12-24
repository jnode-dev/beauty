/** 站內連結一律經過這裡，部署在子路徑（GitHub Pages 專案網址）時才不會失效。 */
export function url(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (path === '/') return `${base}/`;
  const [pathname, rest = ''] = path.split(/(?=[?#])(.*)/s);
  return `${base}${pathname.replace(/\/$/, '')}/${rest}`;
}

/** public/ 底下的檔案 */
export const asset = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;
