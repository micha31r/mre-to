// In-memory stand-in for the handful of Redis commands this app uses.
// Used by the local dev server and the tests; never in production.

export function createMemoryRedis() {
  const data = new Map(); // key -> { value, expiresAt? }; value is a string, Map (hash) or Map (zset)

  function entry(key) {
    const e = data.get(key);
    if (e && e.expiresAt && e.expiresAt <= Date.now()) {
      data.delete(key);
      return undefined;
    }
    return e;
  }

  function hash(key) {
    let e = entry(key);
    if (!e) data.set(key, (e = { value: new Map() }));
    return e.value;
  }

  const ops = {
    GET: ([k]) => entry(k)?.value ?? null,
    MGET: (keys) => keys.map((k) => entry(k)?.value ?? null),
    SET: ([k, v, ...opts]) => {
      if (opts.some((o) => o.toUpperCase() === 'NX') && entry(k)) return null;
      data.set(k, { value: v });
      return 'OK';
    },
    DEL: (keys) => keys.filter((k) => entry(k) && data.delete(k)).length,
    EXISTS: (keys) => keys.filter((k) => entry(k)).length,
    INCR: ([k]) => {
      const e = entry(k);
      const n = (e ? Number(e.value) : 0) + 1;
      data.set(k, { ...e, value: String(n) });
      return n;
    },
    EXPIRE: ([k, seconds, flag]) => {
      const e = entry(k);
      if (!e || (flag?.toUpperCase() === 'NX' && e.expiresAt)) return 0;
      e.expiresAt = Date.now() + Number(seconds) * 1000;
      return 1;
    },
    RENAME: ([from, to]) => {
      const e = entry(from);
      if (!e) throw new Error('ERR no such key');
      data.delete(from);
      data.set(to, e);
      return 'OK';
    },
    SADD: ([k, ...members]) => {
      let e = entry(k);
      if (!e) data.set(k, (e = { value: new Set() }));
      return members.filter((m) => !e.value.has(m) && e.value.add(m)).length;
    },
    HINCRBY: ([k, f, by]) => {
      const h = hash(k);
      const n = Number(h.get(f) ?? 0) + Number(by);
      h.set(f, String(n));
      return n;
    },
    HSET: ([k, ...pairs]) => {
      const h = hash(k);
      for (let i = 0; i < pairs.length; i += 2) h.set(pairs[i], pairs[i + 1]);
      return pairs.length / 2;
    },
    HMGET: ([k, ...fields]) => fields.map((f) => entry(k)?.value.get(f) ?? null),
    HGETALL: ([k]) => [...(entry(k)?.value ?? new Map())].flat(),
    ZADD: ([k, score, member]) => {
      const z = hash(k);
      const isNew = !z.has(member);
      z.set(member, Number(score));
      return isNew ? 1 : 0;
    },
    ZREM: ([k, ...members]) => members.filter((m) => entry(k)?.value.delete(m)).length,
    ZRANGE: ([k, start, stop, ...opts]) => {
      const sorted = [...(entry(k)?.value ?? new Map())].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
      if (opts.some((o) => o.toUpperCase() === 'REV')) sorted.reverse();
      const end = Number(stop) < 0 ? sorted.length + Number(stop) + 1 : Number(stop) + 1;
      return sorted.slice(Number(start), end).map(([member]) => member);
    },
  };

  function run(args) {
    const [name, ...rest] = args.map(String);
    const op = ops[name.toUpperCase()];
    if (!op) throw new Error(`Memory redis does not implement ${name}`);
    return op(rest);
  }

  return {
    async pipeline(commands) {
      return commands.map(run);
    },
    async command(...args) {
      return run(args);
    },
  };
}
