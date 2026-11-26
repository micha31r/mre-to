// The Vercel Function. vercel.json rewrites every path on the domain here.

import { waitUntil } from '@vercel/functions';
import { createApp } from '../src/app.js';

const handle = createApp({ env: process.env, waitUntil });

export default { fetch: handle };
