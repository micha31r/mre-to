// Minimal Upstash Redis client over its REST API. Every call is one HTTPS
// request; `pipeline` sends several commands in that one request.

export function createUpstash({ url, token, fetch = globalThis.fetch }) {
  const base = url.replace(/\/+$/, '');

  async function pipeline(commands) {
    if (commands.length === 0) return [];
    const res = await fetch(`${base}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands.map((args) => args.map(String))),
    });
    if (!res.ok) throw new Error(`Redis request failed (${res.status}): ${await res.text()}`);
    const results = await res.json();
    return results.map((r, i) => {
      if (r.error) throw new Error(`Redis ${commands[i][0]} failed: ${r.error}`);
      return r.result;
    });
  }

  return {
    pipeline,
    async command(...args) {
      return (await pipeline([args]))[0];
    },
  };
}

// Vercel's Upstash integration sets KV_REST_API_*; a direct Upstash setup uses UPSTASH_REDIS_REST_*.
export function redisFromEnv(env) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  return url && token ? createUpstash({ url, token }) : null;
}
