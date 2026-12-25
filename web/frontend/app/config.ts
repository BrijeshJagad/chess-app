// Defaults to same-origin (single-module Express + Next.js server).
// Override NEXT_PUBLIC_API_URL / NEXT_PUBLIC_WS_URL for Cloudflare Pages + Workers split hosting.
export const API_BASE_URL: string = (process.env['NEXT_PUBLIC_API_URL'] || '').replace(/\/+$/, '');
export const WS_BASE_URL: string = (process.env['NEXT_PUBLIC_WS_URL'] || '').replace(/\/+$/, '');

/**
 * Engine execution mode:
 * - 'wasm': always run Stockfish 19 lite WASM directly in the browser Web Worker
 * - 'server': always call the Node/Express Stockfish API
 * - 'auto' (default): try server API first; seamlessly fall back to Browser Stockfish 19 WASM
 */
export const ENGINE_MODE: 'auto' | 'wasm' | 'server' = (() => {
  const raw = (process.env['NEXT_PUBLIC_ENGINE_MODE'] || 'auto').toLowerCase();
  if (raw === 'wasm' || raw === 'server') return raw;
  return 'auto';
})();

export function apiUrl(path: string): string {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function resolveWsUrl(): string {
  if (typeof window === 'undefined') return '';
  if (WS_BASE_URL) {
    if (/^wss?:\/\//i.test(WS_BASE_URL)) {
      return WS_BASE_URL.endsWith('/ws') ? WS_BASE_URL : `${WS_BASE_URL}/ws`;
    }
    const ws = WS_BASE_URL.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return ws.endsWith('/ws') ? ws : `${ws}/ws`;
  }
  if (API_BASE_URL) {
    const wsBase = API_BASE_URL.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://');
    return `${wsBase}/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}
