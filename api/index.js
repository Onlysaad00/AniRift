import { app } from '../server/index.js';

export default function handler(req, res) {
  // Restore the API path after Vercel rewrites it to this function.
  const url = new URL(req.url, 'https://localhost');
  const path = url.searchParams.get('__anirift_path');
  if (path !== null) {
    url.searchParams.delete('__anirift_path');
    req.url = '/api/' + path + (url.search || '');
  }
  return app(req, res);
}
