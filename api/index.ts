import { waitUntil } from "@vercel/functions";

import { createApp } from "../server/app.ts";
import { connectRedis } from "../server/redis.ts";


const handleRequest = createApp({
  environment: process.env,
  redis: connectRedis(process.env),
  waitUntil,
});

export default { fetch: handleRequest };
