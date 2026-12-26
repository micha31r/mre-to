import type { Redis } from "./redis.ts";


type Entry = {
  value: string | Map<string, number>;
  expiresAt: number;
};

/**
 * Stands in for Redis while developing and testing, with the commands that the server
 * uses.
 */
export function createMemoryRedis(): Redis {
  const entries = new Map<string, Entry>();

  function read(key: string): Entry | undefined {
    const entry = entries.get(key);
    return entry !== undefined && entry.expiresAt > Date.now() ? entry : undefined;
  }

  function readText(key: string): string | null {
    return (read(key)?.value as string | undefined) ?? null;
  }

  function readSet(key: string): Map<string, number> {
    return (read(key)?.value as Map<string, number> | undefined) ?? new Map();
  }

  function save(key: string, value: Entry["value"], expiresAt = Infinity) {
    entries.set(key, { value, expiresAt });
  }

  function runCommand([name, key, ...values]: string[]): unknown {
    switch (name) {
      case "GET":
        return readText(key);
      case "MGET":
        return [key, ...values].map(readText);
      case "SET": {
        if (values.includes("NX") && read(key) !== undefined) {
          return null;
        }

        const seconds = values.includes("EX") ? Number(values.at(-1)) : Infinity;
        save(key, values[0], Date.now() + seconds * 1000);
        return "OK";
      }
      case "DEL":
        return Number(entries.delete(key));
      case "INCR": {
        const count = Number(readText(key) ?? 0) + 1;
        save(key, String(count), read(key)?.expiresAt);
        return count;
      }
      case "EXPIRE": {
        const entry = read(key);

        if (entry === undefined || entry.expiresAt !== Infinity) {
          return 0;
        }

        entry.expiresAt = Date.now() + Number(values[0]) * 1000;
        return 1;
      }
      case "ZADD":
        save(key, new Map([...readSet(key), [values[1], Number(values[0])]]));
        return 1;
      case "ZREM":
        return Number(readSet(key).delete(values[0]));
      case "ZRANGE":
        return [...readSet(key)].sort((one, other) => other[1] - one[1]).map(([member]) => member);
      default:
        throw new Error(`The stand-in for Redis has no ${name}.`);
    }
  }

  return {
    async run(...commands) {
      return commands.map((command) => runCommand(command.map(String)));
    },
  };
}
