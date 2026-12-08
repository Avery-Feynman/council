// The Council — Social pulse relay (Cloudflare Worker)
// Holds your Monid API key so the phone app never sees it, and lets the app
// (which runs in a browser) reach Monid's free Reddit / YouTube / TikTok search.
// The app does the searching itself and uses this relay as a thin, streaming
// pass-through, so the Worker stays within Cloudflare's free-plan CPU limit.
// POST /social (all-in-one search) is kept for older app versions.
//
// Secrets to set in Cloudflare (Settings → Variables and Secrets):
//   MONID_KEY    your Monid API key (monid_live_…)
//   RELAY_TOKEN  a long random password; paste the same one into the app
// Optional plain variables:
//   ALLOWED_ORIGINS  comma-separated origins allowed to call this relay
//                    (default: https://avery-feynman.github.io)
//   ALLOW_PAID       "1" to allow paid (non-/free/) Monid endpoints. Default off,
//                    so the relay can never spend your Monid credit by accident.

const MONID = 'https://api.monid.ai';
const PLATFORMS = ['reddit', 'youtube', 'tiktok'];
const QUERY_KEYS = /^(query|q|keyword|keywords|search|search_?query|search_?term|term|searchTerms?)$/i;
const LIMIT_KEYS = /^(limit|max|max_?results|maxItems|count|num|size|page_?size)$/i;
const cache = { providers: {}, schemas: {} }; // per-isolate cache

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || 'https://avery-feynman.github.io').split(',').map(s => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes('*') || allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? (origin || '*') : allowed[0],
      'Access-Control-Allow-Headers': 'content-type, x-relay-token',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origin && !okOrigin) return json({ error: 'This origin is not allowed to use the relay.' }, 403);
    if (!env.RELAY_TOKEN || req.headers.get('x-relay-token') !== env.RELAY_TOKEN) return json({ error: 'Wrong or missing relay token.' }, 401);
    if (!env.MONID_KEY) return json({ error: 'MONID_KEY is not set on the relay.' }, 500);

    const url = new URL(req.url);
    const base = env.MONID_BASE || MONID; // overridable for testing
    const monid = (path, body, method = 'POST') => fetch(base + path, {
      method,
      headers: { Authorization: `Bearer ${env.MONID_KEY}`, 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });

    try {
      if (url.pathname === '/health') {
        const r = await monid('/v1/auth/whoami', null, 'GET');
        return json({ ok: r.ok, monidStatus: r.status, version: 2 });
      }
      if (url.pathname === '/social' && req.method === 'POST') {
        const body = await req.json().catch(() => ({}));
        const query = String(body.query || '').trim().slice(0, 300);
        if (!query) return json({ error: 'Missing query.' }, 400);
        const plats = (Array.isArray(body.platforms) ? body.platforms : PLATFORMS).filter(p => PLATFORMS.includes(p));
        const limit = Math.max(1, Math.min(10, Number(body.limit) || 6));
        const results = {}, errors = {};
        await Promise.all(plats.map(async p => {
          try { results[p] = await searchPlatform(monid, p, query, limit); }
          catch (e) { errors[p] = String(e.message || e).slice(0, 300); }
        }));
        return json({ query, results, errors });
      }
      // Passthrough used by the app: /v1/discover, /v1/inspect, /v1/run, /v1/runs/:id
      if (url.pathname.startsWith('/v1/')) {
        let body = null;
        if (req.method === 'POST') {
          body = await req.json().catch(() => ({}));
          if (url.pathname === '/v1/run' && env.ALLOW_PAID !== '1' && !String(body.endpoint || '').startsWith('/free/'))
            return json({ error: 'Only free (/free/…) endpoints are allowed through this relay.' }, 403);
        }
        if (req.method === 'GET' && !/^\/v1\/(runs\/[\w-]+|auth\/whoami)$/.test(url.pathname))
          return json({ error: 'Only GET /v1/runs/:id is forwarded.' }, 403);
        const r = await monid(url.pathname, body, req.method === 'GET' ? 'GET' : 'POST');
        // Stream Monid's answer straight through: no parsing here, so big results stay within the free plan's CPU limit.
        return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json' } });
      }
      return json({ error: 'Not found. Use POST /social or GET /health.' }, 404);
    } catch (e) {
      return json({ error: 'Relay error: ' + (e.message || e) }, 502);
    }
  },
};

async function providerFor(monid, platform) {
  const ep = `/free/${platform}/search`;
  if (cache.providers[ep]) return cache.providers[ep];
  const r = await monid('/v1/discover', { query: `free ${platform} search`, limit: 20, minScore: 0.01 });
  if (!r.ok) throw new Error(`Monid discover failed (${r.status})`);
  const d = await r.json();
  const hit = (d.results || []).find(x => x.endpoint === ep) || (d.results || []).find(x => String(x.endpoint || '').startsWith(`/free/${platform}/`));
  if (!hit) throw new Error(`Monid did not list ${ep}`);
  cache.providers[ep] = hit.provider;
  return hit.provider;
}

async function schemaFor(monid, provider, endpoint) {
  const k = provider + ' ' + endpoint;
  if (cache.schemas[k]) return cache.schemas[k];
  const r = await monid('/v1/inspect', { provider, endpoint });
  if (!r.ok) throw new Error(`Monid inspect failed (${r.status})`);
  const d = await r.json();
  const props = { ...(d.input?.queryParams?.properties || {}), ...(d.input?.body?.properties || {}), ...(d.input?.pathParams?.properties || {}) };
  const required = [...(d.input?.queryParams?.required || []), ...(d.input?.body?.required || [])];
  cache.schemas[k] = { props, required };
  return cache.schemas[k];
}

function buildInput(schema, query, limit) {
  const { props, required } = schema;
  const keys = Object.keys(props);
  let qk = keys.find(k => QUERY_KEYS.test(k)) || required.find(k => (props[k]?.type || 'string') === 'string') || keys.find(k => props[k]?.type === 'string') || 'query';
  const input = {};
  input[qk] = props[qk]?.type === 'array' ? [query] : query;
  const lk = keys.find(k => LIMIT_KEYS.test(k) && ['number', 'integer'].includes(props[k]?.type));
  if (lk) input[lk] = Math.min(limit, props[lk].maximum || limit);
  return input;
}

async function runEndpoint(monid, provider, endpoint, input) {
  let r = await monid('/v1/run', { provider, endpoint, input });
  let d = await r.json().catch(() => ({}));
  if (r.status === 202 && d.runId) {
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) {
      await new Promise(res => setTimeout(res, 1500));
      const p = await monid(`/v1/runs/${encodeURIComponent(d.runId)}`, null, 'GET');
      d = await p.json().catch(() => ({}));
      if (['COMPLETED', 'FAILED', 'BLOCKED', 'STOPPED', 'TIMED_OUT'].includes(d.status)) break;
    }
    if (d.status !== 'COMPLETED') throw new Error(`run ${String(d.status || 'did not finish').toLowerCase()}${d.reason ? ': ' + d.reason : ''}`);
  } else if (!r.ok) {
    throw new Error(d.message || d.error || `Monid run failed (${r.status})`);
  }
  const hs = d.providerResponse?.httpStatus;
  if (hs && hs >= 400) throw new Error(hs === 429 ? 'free limit reached for now (429)' : `provider returned ${hs}`);
  return d.output ?? d;
}

async function searchPlatform(monid, platform, query, limit) {
  const endpoint = `/free/${platform}/search`;
  const provider = await providerFor(monid, platform);
  const schema = await schemaFor(monid, provider, endpoint);
  const out = await runEndpoint(monid, provider, endpoint, buildInput(schema, query, limit));
  return normalize(out, platform).slice(0, limit);
}

function firstArray(o, depth = 0) {
  if (Array.isArray(o)) return o;
  if (!o || typeof o !== 'object' || depth > 3) return [];
  for (const k of ['items', 'results', 'data', 'posts', 'videos', 'children', 'list', 'aweme_list']) {
    const a = firstArray(o[k], depth + 1); if (a.length) return a;
  }
  for (const v of Object.values(o)) { const a = firstArray(v, depth + 1); if (a.length) return a; }
  return [];
}
const pick = (o, ks) => { for (const k of ks) { const v = k.split('.').reduce((a, b) => (a == null ? a : a[b]), o); if (v != null && v !== '') return v; } return null; };
function normalize(out, platform) {
  return firstArray(out).map(raw => {
    const it = raw && raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? { ...raw, ...raw.data } : raw || {};
    let url = pick(it, ['url', 'link', 'permalink', 'webpage_url', 'share_url', 'shareUrl', 'videoUrl', 'video_url']);
    if (typeof url === 'string' && url.startsWith('/')) url = (platform === 'reddit' ? 'https://www.reddit.com' : '') + url;
    if (!url && platform === 'youtube') { const id = pick(it, ['videoId', 'video_id', 'id.videoId', 'id']); if (typeof id === 'string') url = 'https://www.youtube.com/watch?v=' + id; }
    const text = pick(it, ['selftext', 'text', 'body', 'content', 'description', 'desc', 'caption', 'snippet']);
    return {
      platform,
      title: String(pick(it, ['title', 'name', 'headline']) || (text ? String(text).slice(0, 90) : '(untitled)')).slice(0, 200),
      text: text ? String(text).replace(/\s+/g, ' ').slice(0, 400) : '',
      url: typeof url === 'string' ? url : '',
      author: String(pick(it, ['author', 'username', 'uploader', 'channelTitle', 'channel', 'channelName', 'author.uniqueId', 'author.nickname']) || '').slice(0, 80),
      where: String(pick(it, ['subreddit_name_prefixed', 'subreddit', 'channelTitle', 'channel']) || '').slice(0, 80),
      score: pick(it, ['score', 'ups', 'upvotes', 'viewCount', 'view_count', 'views', 'playCount', 'play_count', 'stats.playCount', 'likeCount', 'digg_count']),
      comments: pick(it, ['num_comments', 'numComments', 'commentCount', 'comment_count', 'stats.commentCount']),
      date: String(pick(it, ['created_utc', 'created', 'publishedAt', 'published_at', 'createTime', 'create_time', 'upload_date', 'date']) || ''),
    };
  }).filter(x => x.title || x.text);
}
