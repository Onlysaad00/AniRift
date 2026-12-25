// Optional direct-stream provider, deliberately kept off the browser bundle.
// Built independently after reviewing AniTeams' server-side provider separation.
import { HiAnime } from 'aniwatch';
import { cached } from '../lib/cache.js';
const scraper = new HiAnime.Scraper();
export const providerStatus = {
  name: 'AniWatch',
  available: null,
  checkedAt: null,
  message: 'Not checked yet',
};
async function call(method, args) {
  let timer;
  try {
    const result = await Promise.race([
      scraper[method](...args),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('AniWatch did not respond within 14 seconds.')),
          14000,
        );
      }),
    ]);
    Object.assign(providerStatus, {
      available: true,
      checkedAt: new Date().toISOString(),
      message: 'Connected',
    });
    return result;
  } catch (err) {
    Object.assign(providerStatus, {
      available: false,
      checkedAt: new Date().toISOString(),
      message: 'The AniWatch upstream is unavailable from this server.',
    });
    const e = new Error(providerStatus.message + ' Please use the Anikoto embed provider.');
    e.status = 503;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export const search = (q) => cached(`aw:search:${q}`, 1800000, () => call('search', [q, 1]));
export const episodes = (id) =>
  cached(`aw:episodes:${id}`, 900000, () => call('getEpisodes', [id]));
export const servers = (id) =>
  cached(`aw:servers:${id}`, 900000, () => call('getEpisodeServers', [id]));
export const sources = (id, server = 'hd-1', category = 'sub') =>
  cached(
    `aw:sources:${id}:${server}:${category}`,
    180000,
    () => call('getEpisodeSources', [id, server, category]),
    { stale: false },
  );
