import type { Environment } from "./app.ts";


type RedisCommand = (string | number)[];

export type Redis = {
  // Sends the commands in one request, and returns one result for each.
  run: (...commands: RedisCommand[]) => Promise<unknown[]>;
};

/**
 * Connects to Upstash Redis through its REST API.
 */
export function connectRedis(environment: Environment): Redis {
  // Upstash itself names the first of each two, and its integration in Vercel the second.
  const url = environment.UPSTASH_REDIS_REST_URL || environment.KV_REST_API_URL;
  const token = environment.UPSTASH_REDIS_REST_TOKEN || environment.KV_REST_API_TOKEN;

  return {
    async run(...commands) {
      if (!url || !token) {
        throw new Error("Set KV_REST_API_URL and KV_REST_API_TOKEN.");
      }

      const response = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(commands),
      });

      if (!response.ok) {
        throw new Error(`Redis answered with status ${response.status}.`);
      }

      const results = (await response.json()) as { result: unknown; error?: string }[];
      const failure = results.find((result) => result.error !== undefined);

      if (failure !== undefined) {
        throw new Error(`Redis refused a command: ${failure.error}`);
      }

      return results.map((result) => result.result);
    },
  };
}
