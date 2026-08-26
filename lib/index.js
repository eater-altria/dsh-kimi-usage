/**
 * dsh-kimi-usage — host half (plain JavaScript, ESM).
 *
 * Serves GET /api/kimi-usage/usages (loopback only):
 *   1. Reads the kimi-coding API key env name from settings
 *      (llm-pi-ai.providers.kimi-coding.apiKeyEnv, fallback KIMI_CODING_API_KEY);
 *   2. Resolves the key value through the credentials service (per call, never cached);
 *   3. Fetches https://api.kimi.com/coding/v1/usages with a Bearer header;
 *   4. Returns compact JSON: the 5-hour window (limits[] 300-minute entry),
 *      the weekly quota (top-level usage), membership, parallel limit and the
 *      credential source label.
 */

export const name = 'kimi-usage'

/** credentials resolves the API key; webServer carries the browser-facing route. */
export const inject = ['credentials', 'webServer']

const API_URL = 'https://api.kimi.com/coding/v1/usages'
const ROUTE_PATH = '/api/kimi-usage/usages'
const FETCH_TIMEOUT_MS = 12_000
const FALLBACK_KEY_ENV = 'KIMI_CODING_API_KEY'

/** The GUI is a local app: only ever answer same-machine callers. */
function isLoopbackRequest(req) {
  const addr = req?.socket?.remoteAddress || ''
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
}

/** Write one JSON response. */
function writeJson(res, status, body) {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(text)
}

/** Env var name holding the kimi-coding key, from settings when available. */
function readKeyEnvName(settings) {
  if (settings === undefined) return FALLBACK_KEY_ENV
  try {
    const conf = settings.get('llm-pi-ai')
    const name = conf?.providers?.['kimi-coding']?.apiKeyEnv
    return typeof name === 'string' && name.length > 0 ? name : FALLBACK_KEY_ENV
  } catch {
    return FALLBACK_KEY_ENV
  }
}

/** The 5-hour window: the 300-minute entry of limits[], else the first entry. */
function pickFiveHour(limits) {
  if (!Array.isArray(limits) || limits.length === 0) return null
  for (const entry of limits) {
    const w = entry?.window
    if (w && Number(w.duration) === 300 && w.timeUnit === 'TIME_UNIT_MINUTE') {
      return entry.detail ?? null
    }
  }
  return limits[0]?.detail ?? null
}

/** The weekly quota: the top-level usage object, else the longest window entry. */
function pickWeekly(data) {
  if (data?.usage && typeof data.usage === 'object') return data.usage
  if (!Array.isArray(data?.limits)) return null
  for (const entry of data.limits) {
    const w = entry?.window
    if (w && (w.timeUnit === 'TIME_UNIT_DAY' || w.timeUnit === 'TIME_UNIT_WEEK')) {
      return entry.detail ?? null
    }
  }
  return null
}

/** Keep only the four scalars the dialog renders. */
function normDetail(detail) {
  if (!detail) return null
  return {
    limit: String(detail.limit ?? ''),
    used: String(detail.used ?? ''),
    remaining: String(detail.remaining ?? ''),
    resetTime: typeof detail.resetTime === 'string' ? detail.resetTime : '',
  }
}

async function fetchUsages(ctx) {
  const envName = readKeyEnvName(ctx.get('settings'))
  const resolved = await ctx.credentials.resolve(envName)
  if (resolved === undefined || typeof resolved.value !== 'string' || resolved.value.length === 0) {
    return { ok: false, error: `未配置 ${envName}，请先在 dsh 设置中配置 Kimi Coding 的 API key` }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  let data
  try {
    const res = await fetch(API_URL, {
      headers: { authorization: `Bearer ${resolved.value}` },
      signal: controller.signal,
    })
    const text = await res.text()
    if (!res.ok) {
      return { ok: false, error: `用量接口返回 HTTP ${res.status}: ${text.slice(0, 200)}` }
    }
    try {
      data = JSON.parse(text)
    } catch {
      return { ok: false, error: '用量接口返回的不是 JSON: ' + text.slice(0, 200) }
    }
  } catch (error) {
    const aborted = controller.signal.aborted
    return {
      ok: false,
      error: aborted ? '请求用量接口超时' : '请求用量接口失败: ' + String(error?.message ?? error),
    }
  } finally {
    clearTimeout(timer)
  }

  return {
    ok: true,
    fetchedAt: new Date().toISOString(),
    keyEnv: envName,
    keySource: typeof resolved.source === 'string' ? resolved.source : '',
    membership: typeof data?.user?.membership?.level === 'string' ? data.user.membership.level : '',
    fiveHour: normDetail(pickFiveHour(data?.limits)),
    weekly: normDetail(pickWeekly(data)),
    parallel: data?.parallel?.limit ? String(data.parallel.limit) : '',
  }
}

export function apply(ctx) {
  ctx.effect(
    () => {
      const dispose = ctx.webServer.register({
        kind: 'exact',
        path: ROUTE_PATH,
        handler: async (req, res) => {
          if (!isLoopbackRequest(req)) {
            writeJson(res, 403, { ok: false, error: 'forbidden: loopback-only' })
            return
          }
          if (req.method !== 'GET') {
            writeJson(res, 405, { ok: false, error: 'method not allowed: ' + req.method })
            return
          }
          try {
            writeJson(res, 200, await fetchUsages(ctx))
          } catch (error) {
            writeJson(res, 500, { ok: false, error: String(error?.message ?? error) })
          }
        },
      })
      return dispose
    },
    'kimi-usage: route',
  )
}
