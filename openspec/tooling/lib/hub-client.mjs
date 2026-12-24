// sdd-kit: managed file. Do not edit; local changes are overwritten on kit update.
// The Hub client: the module switch, the HTTP requests of the kit-Hub API and their errors. The contract is
// docs/hub-api.md of the sdd-kit repository (API version 1).
//
//   - The module is on only when SDD_HUB_URL and SDD_HUB_TOKEN are both set (hubConfig); a value empty after
//     trimming or still holding a literal `${` (an unexpanded reference) counts as not set.
//   - SDD_HUB_CLIENT_LANGUAGE (az, ru or en) names the client's language (readClientLanguage); it never switches the
//     module. An unknown value counts as no language and gets one line of warning (clientLanguageWarning).
//   - Every request carries `Authorization: Bearer <token>` and `X-SDD-Hub-API: 1`, is sent once (no retry) and
//     waits at most its timeout: HOOK_REQUEST_MS in a hook (HOOK_TOTAL_MS in all, see hubDeadline), TOOL_REQUEST_MS
//     in a tool or command. SDD_HUB_TIME_SCALE (tests only) multiplies every timeout; messages name the nominal one.
//   - Failures are HubError with a kind: unreachable (refused, name lookup, connection closed, no answer in time),
//     token (401), too-old (426, with minApiVersion), too-large (413), not-found (404), other (any other status,
//     an unreadable answer). The token never appears in a message.
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

export const HUB_API_VERSION = 1;
export const NOT_CONFIGURED = 'Hub is not configured: set SDD_HUB_URL and SDD_HUB_TOKEN';
/** A hook waits this long for one request, and HOOK_TOTAL_MS for all of its requests. */
export const HOOK_REQUEST_MS = 3000;
export const HOOK_TOTAL_MS = 10000;
/** A tool or command waits this long for one request. */
export const TOOL_REQUEST_MS = 60000;

/** The values of SDD_HUB_CLIENT_LANGUAGE. */
export const CLIENT_LANGUAGES = ['az', 'ru', 'en'];
/** The warning shows at most this many characters of an unknown value. */
const SHOWN_VALUE_CHARS = 40;

/** Every endpoint the kit calls: method and path template (docs/hub-api.md). */
export const HUB_ENDPOINTS = [
  { name: 'upload', method: 'POST', path: '/api/v1/changes/{change}/upload' },
  { name: 'blob', method: 'PUT', path: '/api/v1/blobs/{sha256}' },
  { name: 'change', method: 'GET', path: '/api/v1/changes/{change}' },
  { name: 'pending', method: 'GET', path: '/api/v1/answers/pending' },
  { name: 'answers', method: 'GET', path: '/api/v1/changes/{change}/answers?pending=1' },
  { name: 'pulled', method: 'POST', path: '/api/v1/changes/{change}/answers/pulled' },
  { name: 'archive', method: 'POST', path: '/api/v1/changes/{change}/archive' },
];

const unset = (v) => {
  const s = String(v ?? '').trim();
  return !s || s.includes('${') ? null : s;
};

/**
 * The client's language from SDD_HUB_CLIENT_LANGUAGE, with the module on or off. Not set: both fields are null; a
 * known value: `clientLanguage` in lower case; any other: `unknownLanguage`, the trimmed value as written.
 * @returns {{ clientLanguage: 'az'|'ru'|'en'|null, unknownLanguage: string|null }}
 */
export function readClientLanguage(env = process.env) {
  const value = unset(env.SDD_HUB_CLIENT_LANGUAGE);
  const language = value?.toLowerCase();
  if (CLIENT_LANGUAGES.includes(language)) return { clientLanguage: language, unknownLanguage: null };
  return { clientLanguage: null, unknownLanguage: value };
}

/**
 * The one-line warning about an unknown client language. The value is shown without the token, on one line and cut
 * to SHOWN_VALUE_CHARS (the token goes first, so the cut leaves no part of it).
 */
export function clientLanguageWarning(value, token = unset(process.env.SDD_HUB_TOKEN)) {
  const chars = [...scrub(value, token).replace(/[\p{C}\p{Z}]+/gu, ' ').trim()];
  const shown = chars.length > SHOWN_VALUE_CHARS ? `${chars.slice(0, SHOWN_VALUE_CHARS).join('')}…` : chars.join('');
  return `SDD_HUB_CLIENT_LANGUAGE has the unknown value "${shown}" (allowed: ${CLIENT_LANGUAGES.join(', ')}); questions go to the Hub without translations`;
}

/**
 * The Hub configuration from the environment, or null when the module is off. The client language is carried along
 * (readClientLanguage) and never decides whether the module is on.
 * @returns {{ url: string, token: string, timeScale: number, clientLanguage: string|null, unknownLanguage: string|null } | null}
 */
export function hubConfig(env = process.env) {
  const url = unset(env.SDD_HUB_URL);
  const token = unset(env.SDD_HUB_TOKEN);
  if (!url || !token) return null;
  const scale = Number(env.SDD_HUB_TIME_SCALE);
  return { url: url.replace(/\/+$/, ''), token, timeScale: Number.isFinite(scale) && scale > 0 ? scale : 1, ...readClientLanguage(env) };
}

export class HubError extends Error {
  /**
   * @param {'unreachable'|'token'|'too-old'|'too-large'|'not-found'|'other'} kind
   * @param {string} message  already free of the token
   * @param {{ status?: number|null, minApiVersion?: number|null, method?: string, path?: string }} [details]
   */
  constructor(kind, message, { status = null, minApiVersion = null, method, path } = {}) {
    super(message);
    this.name = 'HubError';
    this.kind = kind;
    this.status = status;
    this.minApiVersion = minApiVersion;
    this.method = method;
    this.path = path;
  }
}

/** The path of an endpoint with its parameters filled in (each one URL-encoded as one path segment). */
export function hubPath(name, params = {}) {
  const endpoint = HUB_ENDPOINTS.find((e) => e.name === name);
  if (!endpoint) throw new Error(`unknown Hub endpoint ${name}`);
  const path = endpoint.path.replace(/\{(\w+)\}/g, (_, key) => {
    if (params[key] === undefined || params[key] === null || params[key] === '') throw new Error(`Hub endpoint ${name} needs ${key}`);
    return encodeURIComponent(String(params[key]));
  });
  return { method: endpoint.method, path };
}

/**
 * A time budget for several requests (a hook: HOOK_TOTAL_MS). `timeoutFor(ms)` is the nominal timeout of the next
 * request, at most `ms` and at most what is left (0 when the budget is spent); `expired()` tells whether it is spent.
 */
export function hubDeadline(cfg, totalMs = HOOK_TOTAL_MS) {
  const scale = cfg?.timeScale ?? 1;
  const end = Date.now() + totalMs * scale;
  const left = () => Math.max(0, (end - Date.now()) / scale);
  return {
    left,
    expired: () => left() <= 0,
    timeoutFor: (ms = HOOK_REQUEST_MS) => Math.min(ms, Math.floor(left())),
  };
}

const seconds = (ms) => `${Math.round(ms / 100) / 10} s`;

function scrub(text, token) {
  return token ? String(text).split(token).join('***') : String(text);
}

function networkReason(err) {
  switch (err?.code) {
    case 'ECONNREFUSED':
      return 'connection refused';
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return 'host not found';
    case 'ECONNRESET':
    case 'EPIPE':
      return 'connection closed';
    case 'ETIMEDOUT':
    case 'ENETUNREACH':
    case 'EHOSTUNREACH':
      return 'network unreachable';
    default:
      return err?.code ? `network error ${err.code}` : 'network error';
  }
}

function statusError(status, text, method, path) {
  const details = { status, method, path };
  if (status === 401) return new HubError('token', 'Hub rejected the token (SDD_HUB_TOKEN)', details);
  if (status === 426) {
    let min = null;
    try {
      const v = JSON.parse(text)?.minApiVersion;
      if (Number.isInteger(v) && v > 0) min = v;
    } catch {
      // no readable body: the message names no version
    }
    const message = min ? `Hub needs a newer sdd-kit (API ${min} or later); update the kit` : 'Hub needs a newer sdd-kit; update the kit';
    return new HubError('too-old', message, { ...details, minApiVersion: min });
  }
  if (status === 413) return new HubError('too-large', 'Hub refused the file as too large (413)', details);
  if (status === 404) return new HubError('not-found', `Hub does not know ${method} ${path} (404)`, details);
  return new HubError('other', `Hub error: status ${status} on ${method} ${path}`, details);
}

/**
 * Sends one request to the Hub and resolves with the parsed JSON answer (null for an empty one).
 * @param {{ url: string, token: string, timeScale?: number }} cfg  from hubConfig
 * @param {{ method: string, path: string, json?: unknown, body?: Buffer|string, timeoutMs?: number }} req
 *   `json` is sent as JSON, `body` as application/octet-stream; `timeoutMs` is nominal (TOOL_REQUEST_MS by default)
 * @returns {Promise<any>} rejects with HubError
 */
export function hubRequest(cfg, { method, path, json, body, timeoutMs = TOOL_REQUEST_MS }) {
  const token = cfg.token;
  const at = scrub(cfg.url, token);
  const shownPath = scrub(path, token);
  let target;
  try {
    // the Hub's base path is kept: SDD_HUB_URL=https://host/hub sends to https://host/hub/api/v1/...
    const base = new URL(cfg.url);
    const [pathname, query] = path.split('?');
    target = new URL(base.pathname.replace(/\/+$/, '') + pathname, base);
    target.search = query ? `?${query}` : '';
  } catch {
    return Promise.reject(new HubError('unreachable', `Hub could not be reached at ${at}: SDD_HUB_URL is not a valid address`, { method, path: shownPath }));
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    'X-SDD-Hub-API': String(HUB_API_VERSION),
    Accept: 'application/json',
  };
  let payload = null;
  if (json !== undefined) {
    payload = Buffer.from(JSON.stringify(json), 'utf8');
    headers['Content-Type'] = 'application/json';
  } else if (body !== undefined) {
    payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
    headers['Content-Type'] = 'application/octet-stream';
  }
  if (payload) headers['Content-Length'] = String(payload.length);
  const send = target.protocol === 'https:' ? httpsRequest : target.protocol === 'http:' ? httpRequest : null;
  if (!send) {
    return Promise.reject(new HubError('unreachable', `Hub could not be reached at ${at}: SDD_HUB_URL is not an http(s) address`, { method, path: shownPath }));
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const req = send(target, { method, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('error', (err) => finish(reject, new HubError('unreachable', `Hub could not be reached at ${at}: ${networkReason(err)}`, { method, path: shownPath })));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        const status = res.statusCode ?? 0;
        if (status < 200 || status >= 300) return finish(reject, statusError(status, text, method, shownPath));
        if (!text.trim()) return finish(resolve, null);
        try {
          finish(resolve, JSON.parse(text));
        } catch {
          finish(reject, new HubError('other', `Hub error: unreadable answer to ${method} ${shownPath}`, { status, method, path: shownPath }));
        }
      });
    });
    const timer = setTimeout(() => {
      finish(reject, new HubError('unreachable', `Hub could not be reached at ${at}: no answer within ${seconds(timeoutMs)}`, { method, path: shownPath }));
      req.destroy();
    }, Math.max(1, timeoutMs * (cfg.timeScale ?? 1)));
    req.on('error', (err) => finish(reject, new HubError('unreachable', `Hub could not be reached at ${at}: ${networkReason(err)}`, { method, path: shownPath })));
    req.end(payload ?? undefined);
  });
}

const call = (cfg, name, params, extra = {}, opts = {}) => hubRequest(cfg, { ...hubPath(name, params), ...extra, ...opts });

/** Uploads a change's manifest and parsed questions → { url, missing: [sha256] }. */
export const uploadChange = (cfg, change, upload, opts) => call(cfg, 'upload', { change }, { json: upload }, opts);
/** Sends one file's bytes → null. */
export const putBlob = (cfg, sha256, bytes, opts) => call(cfg, 'blob', { sha256 }, { body: bytes }, opts);
/** The state of a change → { url, archived, links }. */
export const getChange = (cfg, change, opts) => call(cfg, 'change', { change }, {}, opts);
/** The project's changes with unpulled answers → { changes: [{ change, questions: [{ number, answerId }] }] }. */
export const pendingAnswers = (cfg, opts) => call(cfg, 'pending', {}, {}, opts);
/** The unpulled answers of a change → { answers: [...] }. */
export const changeAnswers = (cfg, change, opts) => call(cfg, 'answers', { change }, {}, opts);
/** Marks answers pulled: items [{ question, answerId, synced }] → null. */
export const markPulled = (cfg, change, items, opts) => call(cfg, 'pulled', { change }, { json: { items } }, opts);
/** Marks a change archived → null. */
export const markArchived = (cfg, change, opts) => call(cfg, 'archive', { change }, {}, opts);
