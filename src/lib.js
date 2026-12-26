import { useCallback, useEffect, useState } from 'react';
export async function api(path, options = {}) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(path, {
      credentials: 'include',
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
      signal: options.signal || controller.signal,
    });
    const data = await response.json();
    if (!response.ok) {
      const err = new Error(data.error || 'The request could not be completed.');
      err.status = response.status;
      throw err;
    }
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('The request took too long. Please try again.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
export const send = (path, body, method = 'POST') =>
  api(path, { method, body: JSON.stringify(body) });
const remoteCache = new Map();
export function useRemote(path, { cache = true } = {}) {
  const [state, setState] = useState(() => ({
    data: cache ? remoteCache.get(path) : null,
    loading: !!path && !remoteCache.has(path),
    error: null,
  }));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null });
      return;
    }
    let live = true;
    const old = cache && version === 0 ? remoteCache.get(path) : null;
    if (old) {
      setState({ data: old, loading: false, error: null });
      return;
    }
    setState((s) => ({ data: null, loading: true, error: null }));
    api(path)
      .then((data) => {
        remoteCache.set(path, data);
        if (live) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (live) setState({ data: null, loading: false, error });
      });
    return () => {
      live = false;
    };
  }, [path, version, cache]);
  const refresh = useCallback(() => {
    remoteCache.delete(path);
    setVersion((x) => x + 1);
  }, [path]);
  return { ...state, refresh };
}
export const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
export function shortTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
export function timeAgo(date) {
  const seconds = Math.max(
    0,
    (Date.now() - new Date(date.includes('T') ? date : date.replace(' ', 'T') + 'Z').getTime()) /
      1000,
  );
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
export const getLocal = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('ar:' + key)) ?? fallback;
  } catch {
    return fallback;
  }
};
export const setLocal = (key, value) => {
  try {
    localStorage.setItem('ar:' + key, JSON.stringify(value));
  } catch {}
};
export const toQuery = (values) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(values))
    if (v !== '' && v !== null && v !== undefined) q.set(k, String(v));
  return q.toString();
};
export const imgSrc = (src) =>
  typeof src === 'string' &&
  (/^(\/assets\/|\/brand\/|\/api\/image\?)/.test(src) ||
    /^https:\/\/(cdn\.anipixcdn\.co|s4\.anilist\.co|s3\.anilist\.co|image\.tmdb\.org|media\.themoviedb\.org|cdn\.myanimelist\.net)\//.test(
      src,
    ))
    ? src
    : '/brand/placeholder.svg';
export const folders = ['Watching', 'Plan to watch', 'Completed', 'On hold', 'Dropped'];
export const avatars = { rift: '✦', sakura: '✿', moon: '☾', fire: '♨', ocean: '≈', leaf: '❧' };
export function downloadJSON(name, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
