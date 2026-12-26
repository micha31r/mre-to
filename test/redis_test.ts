import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";

import { connectRedis } from "../server/redis.ts";


const SETTINGS = { KV_REST_API_URL: "https://redis.example/", KV_REST_API_TOKEN: "token" };

afterEach(() => mock.restoreAll());

function answerWith(body: unknown, status = 200) {
  return mock.method(globalThis, "fetch", async () => Response.json(body, { status }));
}

test("sends all commands in one request", async () => {
  const fetchMock = answerWith([{ result: "OK" }, { result: null }]);
  const results = await connectRedis(SETTINGS).run(["SET", "a", 1], ["GET", "b"]);
  assert.deepEqual(results, ["OK", null]);

  const [url, options] = fetchMock.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(url, "https://redis.example/pipeline");
  assert.deepEqual(options.headers, { Authorization: "Bearer token" });
  assert.equal(options.body, '[["SET","a",1],["GET","b"]]');
});

test("fails when a command or the request fails", async () => {
  const redis = connectRedis(SETTINGS);
  answerWith([{ result: "OK" }, { error: "ERR wrong type" }]);
  await assert.rejects(redis.run(["SET", "a", 1], ["GET", "b"]), /wrong type/);

  answerWith({ error: "Unauthorized" }, 401);
  await assert.rejects(redis.run(["GET", "a"]), /401/);
  await assert.rejects(connectRedis({}).run(["GET", "a"]), /KV_REST_API_URL/);
});
