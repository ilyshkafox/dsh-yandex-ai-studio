/**
 * Yandex AI Studio: sign-in, account and subscription limits in the sidebar.
 *
 * Portable by design: no user-specific paths. OAuth tokens and account data come
 * exclusively from the Yandex OAuth API (no external CLI is invoked); the folder
 * id comes from YC_FOLDER_ID, plugin settings stored in the profile directory,
 * or a value the user enters in the panel.
 */
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AUTHORIZE_URL = 'https://auth.cloud.yandex.ru/oauth/authorize';
const TOKEN_URL = 'https://auth.cloud.yandex.ru/oauth/token';
const PASSPORT_AUTHORIZE_URL = 'https://oauth.yandex.ru/authorize';
const PASSPORT_TOKEN_URL = 'https://oauth.yandex.ru/token';
const USAGE_URL = 'https://apps.ai.api.cloud.yandex.net/v1/api/codex/usage';
const REDIRECT_URI = 'http://localhost:1455/auth/callback';
const CALLBACK_TIMEOUT_MS = 10 * 60 * 1000;
const USAGE_FRESH_MS = 15 * 1000;

// --- Localization ---------------------------------------------------------------
// Every user-facing phrase lives in locale/<lang>.json. The client half serves
// the `panel` dictionaries through /ai-studio/locales and registers them in the
// DSH locale service (so the panel follows the DSH language); this host half
// renders the OAuth callback page in the visitor's language. English is the
// fallback for every language.
const LOCALE_DIR = join(dirname(fileURLToPath(import.meta.url)), 'locale');
const LOCALES = loadLocaleDictionaries();

function loadLocaleDictionaries() {
  const result = {};
  let names;
  try {
    names = readdirSync(LOCALE_DIR);
  } catch {
    return result;
  }
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -'.json'.length);
    try {
      const data = JSON.parse(readFileSync(join(LOCALE_DIR, name), 'utf8'));
      const panel = data && data.panel;
      if (panel && typeof panel === 'object') result[id] = panel;
    } catch {}
  }
  return result;
}

/** Translate one key through the locale chain (requested language, then English). */
function translate(locale, key, params) {
  for (const id of [locale, 'en']) {
    const template = LOCALES[id] && LOCALES[id][key];
    if (typeof template === 'string') {
      return params
        ? template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
        : template;
    }
  }
  return key;
}

/** Pick a supported locale from an HTTP Accept-Language header; English is the terminal. */
function pickLocale(acceptLanguage) {
  const supported = Object.keys(LOCALES);
  if (supported.length === 0) return 'en';
  for (const part of String(acceptLanguage || '').split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase();
    if (!tag || tag === '*') continue;
    const exact = supported.find((id) => id.toLowerCase() === tag);
    if (exact) return exact;
    const primary = tag.split('-')[0];
    const match = supported.find((id) => id.toLowerCase().split('-')[0] === primary);
    if (match) return match;
  }
  return 'en';
}

/**
 * Error carrying a locale key instead of a pre-rendered message: the panel
 * receives { key, params } through /ai-studio/state and translates it in the
 * active DSH language. Technical errors (OAuth/network messages) travel as
 * { text } and render verbatim.
 */
class LocalizedError extends Error {
  constructor(key, params) {
    super(key);
    this.localeKey = key;
    this.localeParams = params;
  }
}

function errorDescriptor(error) {
  if (error instanceof LocalizedError) {
    return error.localeParams ? { key: error.localeKey, params: error.localeParams } : { key: error.localeKey };
  }
  return { text: error && error.message ? error.message : String(error) };
}

// "cloud" reuses the ycodex OAuth client and needs no secret; "passport" uses
// an OAuth app registered on oauth.yandex.ru (Yandex ID) instead.
function oauthProvider() {
  return process.env.YC_OAUTH_PROVIDER === 'passport' ? 'passport' : 'cloud';
}

function authorizeBase() {
  return oauthProvider() === 'passport' ? PASSPORT_AUTHORIZE_URL : AUTHORIZE_URL;
}

function tokenBase() {
  return oauthProvider() === 'passport' ? PASSPORT_TOKEN_URL : TOKEN_URL;
}

/**
 * Default browser's executable path, read from the http URL association.
 * Cached: undefined = not tried yet, null = not found, string = path.
 */
let browserExeCache;

/** Run `reg` without a shell; ProgId values are validated before reuse. */
function regQuery(args) {
  const result = spawnSync('reg', args, { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  return result && result.status === 0 ? String(result.stdout || '') : '';
}

function getBrowserExe() {
  if (browserExeCache !== undefined) return browserExeCache;
  browserExeCache = null;
  try {
    const progIdOut = regQuery([
      'query',
      'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice',
      '/v', 'ProgId',
    ]);
    const m = progIdOut.match(/ProgId\s+REG_SZ\s+([A-Za-z0-9._-]+)/);
    if (!m) return null;
    const cmdOut = regQuery(['query', `HKCR\\${m[1]}\\shell\\open\\command`, '/ve']);
    const cm = cmdOut.match(/REG_SZ\s+(.+)/);
    if (!cm) return null;
    const cmdLine = cm[1].trim();
    const qm = cmdLine.match(/^"([^"]+)"/);
    browserExeCache = qm ? qm[1] : cmdLine.split(/\s+/)[0];
    return browserExeCache;
  } catch {
    return null;
  }
}

/**
 * Open the authorize URL in the user's default browser, launched from the host
 * process. The DSH GUI is Electron and blocks window.open / target=_blank, so
 * the browser has to be started here.
 *
 * On Windows we hand the URL to the browser executable WITHOUT --new-window:
 * a running browser opens it as a tab in its existing window (and activates
 * it); only when no browser instance is running does a new window start.
 * Falls back to the shell default (Start-Process) otherwise.
 */
function openBrowser(url) {
  const opts = { detached: true, stdio: 'ignore' };
  const shellDefault = () => {
    try {
      if (process.platform === 'win32') {
        const psUrl = String(url).replace(/'/g, "''");
        spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Start-Process '${psUrl}'`], opts).unref();
      } else if (process.platform === 'darwin') {
        spawn('open', [url], opts).unref();
      } else {
        spawn('xdg-open', [url], opts).unref();
      }
    } catch {}
  };
  try {
    if (process.platform === 'win32') {
      const exe = getBrowserExe();
      if (exe) {
        try {
          // No --new-window: reuse the already-running browser instance so the
          // authorize page opens as a tab in the existing window instead of a
          // separate new window.
          const child = spawn(exe, [url], opts);
          child.on('error', () => shellDefault());
          child.unref();
          return true;
        } catch { /* fall through to the shell default */ }
      }
      shellDefault();
      return true;
    }
    if (process.platform === 'darwin') {
      spawn('open', [url], opts).unref();
      return true;
    }
    spawn('xdg-open', [url], opts).unref();
    return true;
  } catch {
    return false;
  }
}

const state = {
  oauthToken: '',
  needsReauth: false,
  account: null,
  usage: null,
  usageAt: 0,
  usageBusy: false,
  folderId: '',
  error: null,
  pending: false,
  loginUrl: '',
  // Language the panel reported when the login started; the OAuth callback
  // page (rendered outside DSH) uses it instead of the browser's own locale.
  loginLocale: '',
  llmTokenAt: 0,
  llmTokenError: '',
  modelProviderAt: 0,
  modelProviderFolder: '',
  modelProviderError: '',
};

const SERVER_KEY = Symbol.for('dsh.yandex-ai-studio.loginServer');
const SERVER6_KEY = Symbol.for('dsh.yandex-ai-studio.loginServer6');
let loginRetryTimer = null;
let loginTimer = null;
let loggedOut = false;
let accountProbeAt = 0;
// Self-heal of the LLM credential: the 6h interval timer does not fire while
// the machine sleeps, so state polls also refresh when the token is stale or
// failed, with a 10-minute backoff between attempts.
const LLM_TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
const LLM_HEAL_BACKOFF_MS = 10 * 60 * 1000;
let llmHealAt = 0;
let llmHealBusy = false;

function closeLoginServer() {
  for (const key of [SERVER_KEY, SERVER6_KEY]) {
    const server = globalThis[key];
    if (server) {
      try { server.close(); } catch {}
      globalThis[key] = null;
    }
  }
}

function clientId() {
  return process.env.YC_OAUTH_CLIENT_ID || 'yc.oauth.ai-agents';
}

function ycConfig() {
  try {
    return readFileSync(join(homedir(), '.config', 'yandex-cloud', 'config.yaml'), 'utf8');
  } catch {
    return '';
  }
}

function settingsPath() {
  // DSH_PROFILE_DIR is not part of the host process environment: DSH injects
  // it only into model shell executions (dsh-shell-env). The in-process way to
  // find the active profile directory is the profileContext service. Keep the
  // env value as a first candidate (harmless where it exists) and resolve the
  // service once, caching the result.
  if (!profileDirCache) {
    const env = process.env.DSH_PROFILE_DIR;
    if (env) {
      profileDirCache = env;
    } else if (hostCtx && typeof hostCtx.get === 'function') {
      try {
        const profile = hostCtx.get('profileContext');
        if (profile && typeof profile.dir === 'string' && profile.dir) profileDirCache = profile.dir;
      } catch {}
    }
  }
  return profileDirCache ? join(profileDirCache, 'yandex-ai-studio.json') : '';
}

let profileDirCache = '';

function loadSettings() {
  const path = settingsPath();
  if (!path) return;
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    if (data && typeof data.folderId === 'string') state.folderId = data.folderId;
    // Show the last resolved account right after startup while the live refresh
    // is in flight. enrichedFolder is intentionally not restored: without it the
    // /state probe re-resolves the organization for the current folder and the
    // cache corrects itself within one network round trip.
    const acc = data && data.account;
    if (acc && typeof acc === 'object') {
      const str = (value) => (typeof value === 'string' ? value : '');
      state.account = {
        name: str(acc.name), login: str(acc.login), email: str(acc.email),
        avatar: str(acc.avatar), org: str(acc.org),
      };
    }
  } catch {}
}

function saveSettings() {
  const path = settingsPath();
  if (!path) return;
  try {
    const acc = state.account;
    const cache = acc && typeof acc === 'object' ? {
      name: acc.name || '', login: acc.login || '', email: acc.email || '',
      avatar: acc.avatar || '', org: acc.org || '',
      enrichedFolder: acc.enrichedFolder || '', updatedAt: Date.now(),
    } : null;
    writeFileSync(path, JSON.stringify({ folderId: state.folderId, account: cache }, null, 2));
  } catch {}
}

function folderId() {
  // The env override bypasses the /folder endpoint's validation, so apply the
  // same id shape here before the value can ever reach a URL path segment.
  const env = process.env.YC_FOLDER_ID;
  if (env && /^[\w-]{5,64}$/.test(env)) return env;
  if (state.folderId) return state.folderId;
  const match = ycConfig().match(/folder-id:\s*([\w-]+)/);
  return match ? match[1] : '';
}

let foldersCache = { list: null, at: 0, failedAt: 0 };
let foldersInflight = null;

// List the folders visible to the signed-in user over REST (resource-manager),
// so the panel can show the current folder name, offer a picker to change it,
// and auto-select when there is exactly one. Yandex Cloud scopes folders under
// a cloud, so this lists the user's clouds first and then each cloud's folders.
// The /state poll calls it while signed in; a short cache, an in-flight guard, a
// bounded timeout and a failure backoff keep it cheap and stop a slow or failing
// endpoint from stalling /state or being hit on every poll.
async function loadFolders() {
  if (!state.oauthToken) return [];
  const now = Date.now();
  if (foldersCache.list && now - foldersCache.at < 60000) return foldersCache.list;
  if (now - foldersCache.failedAt < 60000) return foldersCache.list || [];
  if (foldersInflight) return foldersInflight;
  const token = state.oauthToken;
  foldersInflight = (async () => {
    const RM = 'https://resource-manager.api.cloud.yandex.net/resource-manager/v1';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const cloudsResponse = await fetch(`${RM}/clouds`, { headers, signal: controller.signal });
      // The session may have changed while the request was in flight; drop the
      // result rather than cache or return a previous account's list.
      if (state.oauthToken !== token) return foldersCache.list || [];
      if (!cloudsResponse.ok) {
        // An expired sign-in token here is the same dead end as the limits
        // endpoint: surface the re-login button instead of a silently empty list.
        if (cloudsResponse.status === 401) state.needsReauth = true;
        foldersCache.failedAt = Date.now();
        return foldersCache.list || [];
      }
      const cloudsBody = await cloudsResponse.json().catch(() => ({}));
      if (state.oauthToken !== token) return foldersCache.list || [];
      const clouds = Array.isArray(cloudsBody && cloudsBody.clouds) ? cloudsBody.clouds : [];
      const all = [];
      for (const cloud of clouds) {
        if (!cloud || !cloud.id) continue;
        // One cloud failing — or the shared timeout aborting mid-loop — must not
        // drop the folders already collected from the others, so each cloud is
        // fetched under its own guard and an error only skips that cloud.
        try {
          // The gateway may want the cloud scope as camelCase or snake_case; on a
          // 400 validation error, retry once with the other spelling.
          let fr = null;
          for (const key of ['cloudId', 'cloud_id']) {
            fr = await fetch(`${RM}/folders?${key}=${encodeURIComponent(cloud.id)}`, { headers, signal: controller.signal });
            if (fr.ok || fr.status !== 400) break;
          }
          if (state.oauthToken !== token) return foldersCache.list || [];
          if (fr && fr.status === 401) state.needsReauth = true;
          if (!fr || !fr.ok) continue;
          const fb = await fr.json().catch(() => ({}));
          if (state.oauthToken !== token) return foldersCache.list || [];
          const list = Array.isArray(fb && fb.folders) ? fb.folders : [];
          all.push(...list);
        } catch {
          continue;
        }
      }
      const seen = new Set();
      const list = all.filter((f) => f && f.id && !seen.has(f.id) && seen.add(f.id));
      foldersCache = { list, at: Date.now(), failedAt: 0 };
      return list;
    } catch {
      if (state.oauthToken === token) foldersCache.failedAt = Date.now();
      return foldersCache.list || [];
    } finally {
      clearTimeout(timer);
      foldersInflight = null;
    }
  })();
  return foldersInflight;
}

async function readJson(response) {
  // Guard against a misbehaving endpoint (or an intervening proxy) streaming an
  // unbounded body into host memory; refuse anything declaring over 2 MB.
  const declared = Number(response.headers.get('content-length'));
  if (declared > 2 * 1024 * 1024) return { raw: '' };
  const text = await response.text();
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

function decodeIdToken(idToken) {
  try {
    return JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

async function fetchAccount(oauthToken) {
  try {
    const response = await fetch('https://login.yandex.ru/info?format=json', {
      headers: { Authorization: `OAuth ${oauthToken}` },
    });
    if (!response.ok) return null;
    const info = await readJson(response);
    const account = {
      name: [info.first_name, info.last_name].filter(Boolean).join(' ') || info.display_name || info.login || '',
      login: info.login || '',
      email: (info.emails && info.emails[0]) || info.default_email || '',
      avatar: info.is_avatar_empty || !info.default_avatar_id
        ? ''
        : `https://avatars.yandex.net/get-yapic/${info.default_avatar_id}/islands-50`,
    };
    return account.name || account.login ? account : null;
  } catch {
    return null;
  }
}

function accountFromIdToken(idToken) {
  const claims = idToken ? decodeIdToken(idToken) : null;
  if (!claims) return null;
  const name = claims.name || [claims.given_name, claims.family_name].filter(Boolean).join(' ')
    || claims.preferred_username || claims.email || '';
  if (!name) return null;
  return { name, login: claims.preferred_username || '', email: claims.email || '', avatar: claims.picture || '' };
}

// --- Yandex OAuth -------------------------------------------------------------
// The single credential is the Yandex OAuth sign-in (access) token: the AI
// Studio models endpoint, the limits API, and the org lookup all use it
// directly as a Bearer — no IAM exchange is involved. When the sign-in token
// expires only a fresh sign-in replaces it (state.needsReauth, set by the
// limits endpoint on 401).

// --- DSH model route integration ---------------------------------------------
// The DSH model system routes requests through provider adapters; the pi-ai
// adapter can serve the Yandex AI Studio OpenAI-compatible endpoint
// (apps.ai.api.cloud.yandex.net). That endpoint accepts the Yandex OAuth
// sign-in token directly as a Bearer — the same token the limits API uses — so
// no IAM exchange is needed. The plugin keeps the credential reference
// populated with the current sign-in token through the credentials service.
// The name matches the pi-ai route's apiKeyEnv.
const LLM_TOKEN_REF = 'YANDEX_AI_STUDIO_API_KEY';
// The OAuth sign-in token is persisted in the local credential store so that
// plugin updates and DSH restarts do not log the user out. Logout clears it.
const OAUTH_TOKEN_REF = 'YANDEX_AI_STUDIO_OAUTH_TOKEN';
let hostCtx = null;

function credentialService() {
  return hostCtx && typeof hostCtx.get === 'function' ? hostCtx.get('credentials') : undefined;
}

function configEditorService() {
  return hostCtx && typeof hostCtx.get === 'function' ? hostCtx.get('configEditor') : undefined;
}

// --- Auto-registered DSH model provider -------------------------------------
// The plugin registers its own pi-ai provider route so the Yandex AI Studio
// models appear in the DSH model picker without any manual configuration. The
// route is written into @deepseek-ai/dsh-llm-pi-ai's `providers` config through
// the configEditor service; pi-ai re-reads its config per request, so the route
// takes effect without a restart. The catalogue below is a fixed set of models
// (the folder id is injected per user); the sign-in token is supplied through
// LLM_TOKEN_REF, which refreshLlmToken keeps current.
// The catalogue mirrors the AI Studio docs "base instance models" table
// (https://aistudio.yandex.ru/ru/docs/ai-studio/concepts/generation/models,
// retrieved 2026-12-24): only the chat-capable models with an OpenAI-compatible
// API — images-only (Alice AI ART) and Realtime-only (Speech …) models are
// omitted, and the context windows are the effective limits the docs state.
// The `input` flags mark the models that accept image input (the multimodal
// set, checked against the docs and the Model Gallery on 2026-12-24): GLM 5.4
// and DeepSeek V4.1 Flash take text+image, and so do the Qwen models — Qwen4
// 35B A3B ships a vision encoder (text/image/video in) and Qwen3.6 35B is
// listed as a text+image multimodal model working with Base64 images. Alice AI
// LLM and YandexGPT Pro are text-only (Alice's vision lives in the separate
// Alice AI VLM model, which the OpenAI-compatible chat API does not serve).
const PI_AI_PACKAGE = '@deepseek-ai/dsh-llm-pi-ai';
const MODEL_PROVIDER_KEY = 'yandex-ai-studio';
const MODEL_PROVIDER_BASE_URL = 'https://apps.ai.api.cloud.yandex.net/v1';
const MODEL_CATALOG = [
  { suffix: 'aliceai-llm', name: 'Alice AI LLM', contextWindow: 65536 },
  { suffix: 'aliceai-llm-flash/latest', name: 'Alice AI LLM Flash', contextWindow: 65536, maxTokens: 32768 },
  { suffix: 'yandexgpt-5.1', name: 'YandexGPT Pro 5.1', contextWindow: 32768 },
  { suffix: 'yandexgpt-5-pro', name: 'YandexGPT Pro 5', contextWindow: 32768 },
  { suffix: 'glm-5.4', name: 'GLM 5.4', contextWindow: 262144, maxTokens: 32000, input: ['text', 'image'] },
  { suffix: 'deepseek-v4.1-flash/latest', name: 'DeepSeek V4.1 Flash', contextWindow: 524288, input: ['text', 'image'], reasoningEfforts: { off: null, low: 'low', medium: 'medium', high: 'high' } },
  { suffix: 'qwen4-35b-a3b', name: 'Qwen4 35B A3B', contextWindow: 1048576, input: ['text', 'image'] },
  { suffix: 'qwen3.6-35b-a3b/latest', name: 'Qwen3.6 35B', contextWindow: 262144, maxTokens: 32768, input: ['text', 'image'] },
];

function buildModelProvider(folder) {
  return {
    displayName: 'Yandex AI Studio',
    apiKeyEnv: LLM_TOKEN_REF,
    api: 'openai-completions',
    baseURL: MODEL_PROVIDER_BASE_URL,
    headers: { 'OpenAI-Project': folder },
    models: MODEL_CATALOG.map((m) => {
      const model = { id: `gpt://${folder}/${m.suffix}`, name: m.name };
      if (m.contextWindow) model.contextWindow = m.contextWindow;
      if (m.maxTokens) model.maxTokens = m.maxTokens;
      if (m.input) model.input = m.input;
      if (m.reasoningEfforts) model.reasoningEfforts = m.reasoningEfforts;
      return model;
    }),
  };
}

let providerSyncBusy = false;
// Backoff for retrying a failed provider sync (mirrors the LLM token heal): a
// persistent edit error must not re-run a full reconcile on every state poll.
const PROVIDER_HEAL_BACKOFF_MS = 60 * 1000;
let providerRetryAt = 0;
// Idempotently registers / refreshes the Yandex model provider in the pi-ai
// config. Safe to call repeatedly; a no-op while configEditor or pi-ai is
// unavailable or the folder id is still unknown. Existing providers of other
// routes are preserved — only this plugin's own key is written.
async function syncModelProvider() {
  const configEditor = configEditorService();
  if (!configEditor || typeof configEditor.edit !== 'function') return;
  const folder = folderId();
  if (!folder) return;
  if (providerSyncBusy) return;
  providerSyncBusy = true;
  providerRetryAt = Date.now();
  try {
    const entries = typeof configEditor.entries === 'function' ? configEditor.entries() : [];
    // configEditor.entries() returns cordis Entry instances; the package name
    // and patch id live under entry.options, not on the entry itself.
    const entry = (entries || []).find((e) => e && (e.options?.name === PI_AI_PACKAGE || e.options?.id === 'llm-pi-ai'));
    if (!entry) return; // pi-ai is not mounted in this profile
    const provider = buildModelProvider(folder);
    await configEditor.edit(entry, (current) => {
      const cur = current && typeof current === 'object' ? current : {};
      const prev = cur.providers && typeof cur.providers === 'object' ? cur.providers : {};
      return { ...cur, providers: { ...prev, [MODEL_PROVIDER_KEY]: provider } };
    });
    state.modelProviderAt = Date.now();
    state.modelProviderFolder = folder;
    state.modelProviderError = '';
  } catch (error) {
    state.modelProviderError = error && error.message ? error.message : String(error);
  } finally {
    providerSyncBusy = false;
  }
}

async function persistOauthToken(token) {
  const credentials = credentialService();
  if (!credentials || !token) return;
  // Only persist while this token is still the active session's; a logout that
  // completed before this fire-and-forget write ran must not be resurrected.
  if (state.oauthToken !== token) return;
  try { await credentials.set(OAUTH_TOKEN_REF, token); } catch {}
}

async function clearPersistedOauthToken() {
  const credentials = credentialService();
  if (!credentials) return true;
  try {
    await credentials.unset(OAUTH_TOKEN_REF);
    return true;
  } catch {
    return false;
  }
}

// Restore the persisted sign-in after a plugin update or app restart. When the
// credentials service has not mounted yet (cold-start ordering) it leaves
// restoreDone false so the caller can retry.
let restoreDone = false;
let signinEpoch = 0;

async function restoreSignin() {
  if (loggedOut || restoreDone || state.oauthToken) return;
  const credentials = credentialService();
  if (!credentials) return;
  // Best-effort cleanup: an earlier version persisted an OAuth refresh token that
  // Yandex never issues for this client. The ref is dead now; drop it if present.
  try { await credentials.unset('YANDEX_AI_STUDIO_REFRESH_TOKEN'); } catch {}
  const epoch = signinEpoch;
  let token = '';
  try {
    const resolved = await credentials.resolve(OAUTH_TOKEN_REF);
    token = resolved && resolved.value ? resolved.value : '';
  } catch {
    return; // transient failure: let the retry loop try again
  }
  if (epoch !== signinEpoch) return; // logged out while resolving
  restoreDone = true;
  if (!token) return;
  state.oauthToken = token;
  foldersCache = { list: null, at: 0, failedAt: 0 };
  try {
    const account = (await fetchUserInfo(token))
      || (await fetchAccount(token))
      || null;
    // Only overwrite when the fetch actually returned a profile. A null here
    // (the userinfo endpoints reject the cloud sign-in token) must not wipe out
    // the organization that enrichAccount resolves through the cloud chain.
    if (epoch === signinEpoch && account) {
      const prev = state.account || {};
      // The userinfo profile never carries the organization; keep the cached
      // one until enrichAccount resolves a fresh value.
      state.account = { ...prev, ...account, org: account.org || prev.org || '' };
      saveSettings();
    }
  } catch {}
  void (async () => {
    try {
      await refreshUsage();
      if (epoch !== signinEpoch) return;
      await enrichAccount();
      if (epoch !== signinEpoch) return;
      state.error = null;
    } catch (error) {
      if (epoch !== signinEpoch) return;
      state.error = errorDescriptor(error);
    }
  })();
}

async function refreshLlmToken() {
  const credentials = hostCtx && typeof hostCtx.get === 'function'
    ? hostCtx.get('credentials')
    : undefined;
  if (!credentials) return;
  // The AI Studio endpoint (apps.ai.api.cloud.yandex.net) accepts the OAuth
  // sign-in token directly as a Bearer — the very token the limits API uses.
  // Publish it to the model-route credential; no IAM exchange is involved.
  const token = state.oauthToken;
  if (!token) return;
  try {
    await credentials.set(LLM_TOKEN_REF, token);
    // A logout may have completed while this write was in flight. If the active
    // session changed (or cleared), drop what we just published instead of
    // leaving a usable token behind a logged-out state.
    if (state.oauthToken !== token) {
      try { await credentialService()?.unset(LLM_TOKEN_REF); } catch {}
      return;
    }
    state.llmTokenAt = Date.now();
    state.llmTokenError = '';
  } catch (error) {
    state.llmTokenError = error && error.message ? error.message : String(error);
  }
}

async function fetchUserInfo(oauthToken) {
  for (const url of ['https://auth.cloud.yandex.ru/oauth/userinfo', 'https://login.yandex.ru/info?format=json']) {
    try {
      const response = await fetch(url, { headers: { Authorization: `Bearer ${oauthToken}` } });
      if (!response.ok) continue;
      const info = await readJson(response);
      const name = info.name
        || [info.given_name, info.family_name].filter(Boolean).join(' ')
        || info.preferred_username || info.login || '';
      if (!name) continue;
      return {
        name,
        email: info.email || '',
        login: info.preferred_username || info.login || '',
        avatar: info.picture || '',
      };
    } catch {}
  }
  return null;
}

async function fetchUsage() {
  const folder = folderId();
  if (!folder) throw new LocalizedError('errNoFolder');
  if (!state.oauthToken) throw new LocalizedError('errNoToken');
  const response = await fetch(USAGE_URL, {
    headers: { Authorization: `Bearer ${state.oauthToken}`, 'x-folder-id': folder },
  });
  const body = await readJson(response);
  if (response.ok) {
    state.usage = body;
    state.usageAt = Date.now();
    state.needsReauth = false;
    return body;
  }
  // A 401 from the limits endpoint means the sign-in token itself is no longer
  // valid; only a fresh sign-in can replace it, so show the re-login button.
  if (response.status === 401) state.needsReauth = true;
  throw new Error(`Usage: ${response.status} ${body.error?.message || body.error?.code || 'error'}`);
}

async function enrichAccount() {
  try {
    const token = state.oauthToken;
    if (!token) return;
    const epoch = signinEpoch;
    const headers = { Authorization: `Bearer ${token}` };
    const RM = 'https://resource-manager.api.cloud.yandex.net/resource-manager/v1';
    const OM = 'https://organization-manager.api.cloud.yandex.net/organization-manager/v1';
    const getJson = async (url) => {
      try {
        const response = await fetch(url, { headers });
        return response.ok ? await readJson(response) : null;
      } catch {
        return null;
      }
    };
    // Resolve the organization for the folder actually in use. folderId() reads
    // the id from env / settings / yc config (state.folderId alone can be empty).
    // Primary: the precise chain folder -> cloud -> organization. The folder and
    // cloud resources may not expose those links (API- or version-dependent), so
    // if that yields nothing and the account has exactly one organization, use
    // it — for a single-org account that is the folder's organization. Final
    // fallbacks: the cloud name, then the folder id, so the panel always shows
    // something meaningful.
    let orgName = '';
    let cloudName = '';
    const folder = folderId();
    let orgsList = null;
    const loadOrgs = async () => {
      if (orgsList == null) {
        const orgsBody = await getJson(`${OM}/organizations`);
        orgsList = (orgsBody && orgsBody.organizations) || [];
      }
      return orgsList;
    };
    let cloudId = '';
    let folderBody = null;
    let cloudBody = null;
    if (folder) {
      // folder / cloudId come from the API or the environment; encode them into
      // the path segment so a crafted value cannot rewrite the request path.
      folderBody = await getJson(`${RM}/folders/${encodeURIComponent(folder)}`);
      cloudId = (folderBody && folderBody.cloudId) || '';
    }
    if (cloudId) {
      cloudBody = await getJson(`${RM}/clouds/${encodeURIComponent(cloudId)}`);
      cloudName = (cloudBody && cloudBody.name) || '';
      const organizationId = cloudBody && cloudBody.organizationId;
      if (organizationId) {
        const org = (await loadOrgs()).find((item) => item.id === organizationId);
        // Organization.title is the display name; .name is an internal slug.
        orgName = (org && (org.title || org.name)) || '';
      }
    }
    if (!orgName) {
      const list = await loadOrgs();
      if (list.length === 1) orgName = list[0].title || list[0].name || '';
    }
    // The session may have been replaced (logout / re-login) while the folder ->
    // cloud -> organization fetches were in flight; drop the stale result instead
    // of writing it over the fresh session's account.
    if (epoch !== signinEpoch || state.oauthToken !== token) return;
    const email = (state.account && state.account.email) || '';
    state.account = {
      name: '', login: '', email: '', avatar: '',
      ...(state.account || {}),
      // Organization title first; the account email is the next fallback (once a
      // profile is available), then the cloud name, then the folder id.
      org: orgName || email || cloudName || folder || '',
    };
    // Mark the current folder as enriched so the /state probe stops polling once
    // it is resolved, and re-arms automatically if the folder changes.
    state.account.enrichedFolder = folder;
    // Persist the resolved display values so the panel shows them immediately
    // after the next startup while the live refresh is in flight.
    saveSettings();
  } catch {}
}

function limitsView() {
  const rate = state.usage?.rate_limit;
  if (!rate) return null;
  const pick = (window) => window ? {
    usedPercent: window.used_percent,
    resetAt: window.reset_at,
    windowSeconds: window.limit_window_seconds,
  } : null;
  return {
    plan: state.usage.plan_type || '',
    allowed: !!rate.allowed,
    primary: pick(rate.primary_window),
    secondary: pick(rate.secondary_window),
  };
}

function stateView() {
  const folder = folderId();
  return {
    loggedIn: !!state.oauthToken,
    needsReauth: !!state.oauthToken && state.needsReauth,
    pending: state.pending,
    loginUrl: state.pending ? state.loginUrl : '',
    account: state.account,
    limits: limitsView(),
    folderId: folder,
    needsFolder: !!state.oauthToken && !folder,
    folders: state.oauthToken
      ? (foldersCache.list || []).map((f) => ({ id: f.id, name: f.name || f.id }))
      : [],
    error: state.error || null,
    llmToken: state.llmTokenError
      ? { error: state.llmTokenError }
      : state.llmTokenAt ? { ok: true, at: state.llmTokenAt } : null,
    modelProvider: state.modelProviderError
      ? { error: state.modelProviderError }
      : state.modelProviderAt ? { ok: true, folder: state.modelProviderFolder, at: state.modelProviderAt } : null,
  };
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function escHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function callbackPage(result, req) {
  // The callback tab is a plain browser page outside the DSH GUI, so it uses
  // the language the panel reported at login start; the request's
  // Accept-Language header is only the fallback.
  const requested = state.loginLocale && LOCALES[state.loginLocale] ? state.loginLocale : '';
  const locale = requested || pickLocale(req && req.headers ? req.headers['accept-language'] : '');
  const tr = (key, params) => translate(locale, key, params);
  const ok = !!(result && result.ok);
  const detail = result && result.detail ? escHtml(result.detail) : '';
  const text = ok
    ? tr('callbackSuccess')
    : tr('callbackFailed', { detail: detail || escHtml(tr('callbackUnknownError')) });
  const color = ok ? '#111' : '#d9534f';
  // Best-effort auto-close: the tab was opened by the host process, so most
  // browsers refuse window.close() for it — the manual hint stays hidden and
  // only appears (after a short grace period) when the close did not work.
  const hint = ok
    ? tr('callbackHintOk')
    : tr('callbackHintClosed');
  return '<!doctype html><meta charset="utf-8"><title>AI Studio</title>'
    + `<body style="font:16px system-ui;padding:40px;color:${color}">${text}`
    + `<p id="yc-close-hint" style="font-size:13px;color:#666;display:none">${hint}</p>`
    + '<script>try{window.close()}catch(e){}'
    + 'setTimeout(function(){if(!window.closed){var e=document.getElementById("yc-close-hint");if(e)e.style.display="block";}},400)</script>';
}

function startLogin(locale) {
  if (state.pending) return { started: true, url: state.loginUrl };
  // Keep the panel's language for the OAuth callback page; anything unknown
  // falls back to the request's Accept-Language when the page renders.
  state.loginLocale = locale && LOCALES[locale] ? locale : '';
  clearTimeout(loginRetryTimer);
  clearTimeout(loginTimer);
  closeLoginServer();
  state.error = '';
  state.pending = true;
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const oauthState = randomBytes(16).toString('base64url');
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId(),
    redirect_uri: REDIRECT_URI,
    // profile + email: the OIDC userinfo endpoint then returns name/email.
    scope: oauthProvider() === 'passport'
      ? (process.env.YC_OAUTH_SCOPE || 'login:email login:info')
      : 'openid profile email',
    state: oauthState,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  const authorize = `${authorizeBase()}?${params}`;
  state.loginUrl = authorize;
  let settled = false;

  const handler = async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname !== '/auth/callback') {
      res.writeHead(404).end('Not found');
      return;
    }
    const code = url.searchParams.get('code');
    const error = url.searchParams.get('error');
    const returnedState = url.searchParams.get('state');
    // A prefetch or favicon-style request must not settle the pending login.
    if (!code && !error) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(callbackPage(null, req));
      return;
    }
    if (settled) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(callbackPage({ ok: false, detail: translate(pickLocale(req.headers['accept-language']), 'errSessionClosed') }, req));
      return;
    }
    settled = true;
    clearTimeout(timer);
    clearTimeout(loginRetryTimer);
    closeLoginServer();
    const finish = (result) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(callbackPage(result, req));
    };
    if (error) {
      state.error = { key: 'errLoginDenied', params: { reason: error } };
      state.pending = false;
      finish({ ok: false, detail: error });
      return;
    }
    if (!code || returnedState !== oauthState) {
      // Do not settle the session here: a stray request (for example from
      // another website hitting the loopback port) must not abort the pending
      // login; the user simply starts it again.
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(callbackPage(null, req));
      return;
    }
    try {
      const form = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId(),
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
      });
      if (oauthProvider() === 'passport' && process.env.YC_OAUTH_CLIENT_SECRET) {
        form.set('client_secret', process.env.YC_OAUTH_CLIENT_SECRET);
      }
      const response = await fetch(tokenBase(), {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form,
      });
      const body = await readJson(response);
      if (!response.ok || !body.access_token) {
        throw new Error(`OAuth: ${response.status} ${body.error_description || body.error || 'error'}`);
      }
      // A new session supersedes any in-flight sign-in work; bump the epoch so
      // stale operations abort instead of overwriting the fresh tokens.
      signinEpoch += 1;
      state.oauthToken = body.access_token;
      foldersCache = { list: null, at: 0, failedAt: 0 };
      state.needsReauth = false;
      loggedOut = false;
      // Persist for the next activation (plugin update / DSH restart).
      void persistOauthToken(body.access_token);
      state.account = (await fetchUserInfo(state.oauthToken))
        || (await fetchAccount(state.oauthToken))
        || accountFromIdToken(body.id_token);
      state.pending = false;
      state.error = '';
      finish({ ok: true });
      // Keep the DSH model route credential fresh after a new login.
      void refreshLlmToken();
      // Make sure the model provider route exists (folder id may have just been set).
      void syncModelProvider();
      // Limits are slow; fetch them in the background so the panel switches to
      // the account immediately.
      const epoch = signinEpoch;
      void (async () => {
        try {
          await refreshUsage();
          if (epoch !== signinEpoch) return;
          await enrichAccount();
          if (epoch !== signinEpoch) return;
          state.error = null;
        } catch (error) {
          if (epoch !== signinEpoch) return;
          state.error = errorDescriptor(error);
        }
      })();
    } catch (error) {
      state.error = errorDescriptor(error);
      state.pending = false;
      finish({ ok: false, detail: error.message });
    }
  };

  const server = createServer(handler);

  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    closeLoginServer();
    state.pending = false;
    state.error = { key: 'errLoginTimeout' };
  }, CALLBACK_TIMEOUT_MS);
  loginTimer = timer;

  let retried = false;
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE' && !retried && !settled) {
      retried = true;
      loginRetryTimer = setTimeout(() => {
        if (!settled && state.pending) server.listen(1455, '127.0.0.1');
      }, 600);
      return;
    }
    globalThis[SERVER_KEY] = null;
    clearTimeout(loginTimer);
    state.pending = false;
    state.error = error.code === 'EADDRINUSE'
      ? { key: 'errPortBusy' }
      : { key: 'errPortUnavailable', params: { detail: error.message } };
  });

  // Bind loopback interfaces only (RFC 8252): 127.0.0.1 plus ::1 for browsers
  // that resolve `localhost` to the IPv6 loopback.
  server.listen(1455, '127.0.0.1');
  globalThis[SERVER_KEY] = server;
  try {
    const server6 = createServer(handler);
    server6.on('error', () => {});
    server6.listen(1455, '::1');
    globalThis[SERVER6_KEY] = server6;
  } catch {}

  return { started: true, url: authorize };
}

async function logout() {
  signinEpoch += 1;
  loggedOut = true;
  restoreDone = false;
  clearTimeout(loginTimer);
  clearTimeout(loginRetryTimer);
  closeLoginServer();
  state.pending = false;
  state.loginUrl = '';
  state.loginLocale = '';
  const removed = await clearPersistedOauthToken();
  // The model-route credential is a copy of the sign-in token; drop it too so a
  // logged-out session cannot keep calling the models. Best-effort — it is
  // re-published on the next sign-in.
  try { await credentialService()?.unset(LLM_TOKEN_REF); } catch {}
  state.oauthToken = '';
  foldersCache = { list: null, at: 0, failedAt: 0 };
  state.needsReauth = false;
  state.account = null;
  // Drop the cached display values too: a logged-out session must not show the
  // previous account's name or organization after a restart.
  saveSettings();
  state.usage = null;
  state.usageAt = 0;
  state.llmTokenAt = 0;
  state.llmTokenError = '';
  state.error = removed ? null : { key: 'errLogoutCleanup' };
  return { ok: true };
}

async function refreshUsage() {
  if (state.usageBusy) return stateView();
  state.usageBusy = true;
  try {
    await fetchUsage();
    state.error = null;
  } catch (error) {
    // A missing folder id is already shown by the needsFolder input; keep the
    // error line free of that noise.
    if (folderId()) state.error = errorDescriptor(error);
  } finally {
    state.usageBusy = false;
  }
  return stateView();
}

export const inject = ['webServer'];

export function apply(ctx) {
  hostCtx = ctx;
  // Load persisted settings now, once the host context (and with it the
  // profileContext service) is available; the module-level load at import time
  // could not resolve the profile directory.
  loadSettings();
  const disposers = [
    ctx.webServer.register({
      kind: 'exact',
      path: '/ai-studio/state',
      auth: 'required',
      resource: async () => {
        // Backstop for cold starts: also try to restore on every state poll.
        void restoreSignin();
        if (state.oauthToken && !llmHealBusy && Date.now() - llmHealAt > LLM_HEAL_BACKOFF_MS) {
          const stale = state.llmTokenError
            || !state.llmTokenAt
            || Date.now() - state.llmTokenAt > LLM_TOKEN_TTL_MS;
          if (stale) {
            llmHealAt = Date.now();
            llmHealBusy = true;
            refreshLlmToken().finally(() => { llmHealBusy = false; });
          }
        }
        // Keep the folder list current over REST so the panel can show the
        // current folder name and offer a picker to change it. Awaited (not
        // backgrounded) so the picker is never empty on first paint: a
        // fire-and-forget load leaves foldersCache empty for this poll and,
        // when the client polls slowly, for a whole minute. loadFolders returns
        // its cache instantly when fresh, so this only waits on a real (re)fetch,
        // bounded by that request's timeout. Capture the session before awaiting
        // so a logout/re-login or a concurrent folder choice cannot be
        // overwritten by the single-folder auto-select below.
        if (state.oauthToken) {
          const epoch = signinEpoch;
          const token = state.oauthToken;
          const folders = await loadFolders();
          if (!folderId() && epoch === signinEpoch && state.oauthToken === token
            && folders.length === 1 && folders[0] && folders[0].id) {
            state.folderId = folders[0].id;
            saveSettings();
          }
        }
        if (state.oauthToken
          && (!state.account || state.account.enrichedFolder !== folderId())
          && Date.now() - accountProbeAt > USAGE_FRESH_MS) {
          accountProbeAt = Date.now();
          // Resolve the account profile through the resource-manager chain
          // (folder -> cloud -> organization). Fire-and-forget so a hung
          // resource-manager call cannot stall the /state response; the
          // enrichedFolder marker stops the polling once the current folder is
          // resolved and re-arms it when the folder changes.
          void enrichAccount();
        }
        if (state.oauthToken && !state.usageBusy && Date.now() - state.usageAt > USAGE_FRESH_MS) {
          await refreshUsage();
        }
        // Backstop: (re-)register the model provider when it is not current —
        // first attempt, folder-id changed since the last sync, or a previous
        // attempt failed. A failed sync is retried only after the backoff, so a
        // persistent error does not spin while the panel polls.
        const providerFolder = folderId();
        if (providerFolder && !providerSyncBusy) {
          const providerNeedsSync = state.modelProviderFolder !== providerFolder;
          const providerErrored = !!state.modelProviderError;
          const providerBackoffDone = Date.now() - providerRetryAt >= PROVIDER_HEAL_BACKOFF_MS;
          if ((providerNeedsSync && !providerErrored)
            || (providerBackoffDone && (providerNeedsSync || providerErrored))) {
            void syncModelProvider();
          }
        }
        return json(stateView());
      },
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/ai-studio/locales',
      auth: 'required',
      // The panel dictionaries from locale/<lang>.json; the client registers
      // them in the DSH locale service so the panel follows the DSH language.
      resource: async () => json({ locales: LOCALES }),
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/ai-studio/login',
      auth: 'required',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.writeHead(405, { 'content-type': 'application/json' }).end('{"error":"method"}');
          return;
        }
        // The panel sends its active DSH language; a bounded read keeps a
        // misbehaving client from streaming an unbounded body.
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) break;
        }
        let locale = '';
        try { locale = String(JSON.parse(body || '{}').locale || ''); } catch {}
        const { url } = startLogin(locale);
        // Open the system browser from the host; the GUI stays untouched.
        openBrowser(url);
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end('{"started":true}');
      },
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/ai-studio/folder',
      auth: 'required',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.writeHead(405, { 'content-type': 'application/json' }).end('{"error":"method"}');
          return;
        }
        let body = '';
        let overflow = false;
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) { overflow = true; break; }
        }
        if (overflow) {
          res.writeHead(413, { 'content-type': 'application/json' });
          res.end('{"error":"body too large"}');
          return;
        }
        let folder = '';
        try { folder = String(JSON.parse(body || '{}').folderId || '').trim(); } catch {}
        if (!/^[\w-]{5,64}$/.test(folder)) {
          res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          res.end('{"error":"bad folder id"}');
          return;
        }
        state.folderId = folder;
        saveSettings();
        // The provider header and model ids embed the folder id; re-sync it.
        void syncModelProvider();
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify(stateView()));
      },
    }),
    ctx.webServer.register({
      kind: 'exact',
      path: '/ai-studio/logout',
      auth: 'required',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.writeHead(405, { 'content-type': 'application/json' }).end('{"error":"method"}');
          return;
        }
        await logout();
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end('{"ok":true}');
      },
    }),
  ];
  // Restore a persisted sign-in; on a cold start the credentials service may
  // mount after this plugin, so retry every 2 s until it shows up (max ~1 min).
  void restoreSignin();
  let restoreTries = 0;
  const restoreTimer = setInterval(() => {
    restoreTries += 1;
    if (restoreDone || state.oauthToken || restoreTries > 30) { clearInterval(restoreTimer); return; }
    void restoreSignin();
  }, 2000);

  // Seed the DSH model route credential and register the model provider shortly
  // after activation. The /state backstop retries the provider until configEditor
  // and pi-ai are available (they may mount later on a cold start).
  const seed = setTimeout(() => { void refreshLlmToken(); void syncModelProvider(); }, 3000);
  seed.unref?.();
  const llmTimer = setInterval(() => { void refreshLlmToken(); }, LLM_TOKEN_TTL_MS);
  ctx.effect(() => () => {
    clearTimeout(seed);
    clearTimeout(loginTimer);
    clearTimeout(loginRetryTimer);
    clearInterval(llmTimer);
    clearInterval(restoreTimer);
    for (const dispose of disposers) dispose();
    closeLoginServer();
    hostCtx = null;
    state.pending = false;
    state.loginUrl = '';
  });
}
