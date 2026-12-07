// Cache GET danh muc trong bo nho: gop request trung + TTL ngan, xoa het khi co ghi.
// ponytail: TTL 60s toan cuc; nguoi dung khac sua danh muc thi toi da 60s sau moi thay. Can realtime thi dung Supabase realtime de clearApiCache().
const TTL = 60_000;
const CACHE_PREFIXES = ['/api/san-pham', '/api/danh-sach-may', '/api/cai-dat', '/api/kho-nvl', '/api/nhan-su', '/api/khach-hang', '/api/danh-sach-xe', '/api/quy-doi-vat-lieu'];

const cache = new Map<string, { time: number; promise: Promise<Response> }>();
export const clearApiCache = () => cache.clear();

export function installApiCache() {
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    let url: URL;
    try {
      const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      url = new URL(raw, location.origin);
    } catch {
      return original(input, init);
    }
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return original(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (method !== 'GET') return original(input, init).finally(clearApiCache);
    if (!CACHE_PREFIXES.some(p => url.pathname === p || url.pathname.startsWith(p + '/'))) return original(input, init);
    const reqCache = init?.cache ?? (input instanceof Request ? input.cache : undefined);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (reqCache === 'no-store' || reqCache === 'reload' || headers.has('x-no-cache')) return original(input, init);
    const key = url.href;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.time < TTL) return hit.promise.then(r => r.clone());
    const promise = original(input, init).then(
      res => {
        if (!res.ok && cache.get(key)?.promise === promise) cache.delete(key);
        return res;
      },
      err => {
        if (cache.get(key)?.promise === promise) cache.delete(key);
        throw err;
      }
    );
    cache.set(key, { time: Date.now(), promise });
    return promise.then(r => r.clone());
  };
}
