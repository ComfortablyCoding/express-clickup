# express-clickup

An Express middleware for validating ClickUp [Webhooks](https://clickup.com/integrations/webhooks).

[![Downloads](https://img.shields.io/npm/dm/express-clickup.svg?style=for-the-badge)](https://www.npmjs.com/package/express-clickup)
[![Install size](https://img.shields.io/bundlephobia/min/express-clickup?style=for-the-badge)](https://packagephobia.now.sh/result?p=express-clickup)
![GitHub package.json version](https://img.shields.io/github/package-json/v/ComfortablyCoding/express-clickup?style=for-the-badge)
![NPM](https://img.shields.io/npm/l/express-clickup?style=for-the-badge)

- Zero runtime dependencies
- Verifies signatures over the **raw** request bytes with a constant-time compare
- Reads the raw body itself — no body-parser wiring required
- Ships ESM + CommonJS with TypeScript types; works on Express 4 and 5

## Installation

```sh
npm install express-clickup
pnpm add express-clickup
yarn add express-clickup
bun add express-clickup
```

Requires Node 24+ and Express 4 or 5 (a peer dependency).

## Usage

The middleware reads and verifies the raw request body itself, then assigns the parsed
payload to `req.body` and calls `next()`. **Mount it before any body parser** on the
webhook route.

```js
import express from "express";
import { clickupWebhook } from "express-clickup";
// CommonJS: const { clickupWebhook } = require('express-clickup');

const app = express();

const isValidClickupWebhook = clickupWebhook({
	webhooks: [
		{
			id: "689a169-a000-4985-8676-6902b96d6627",
			secret: "f7bc83f430538424b13298e6aa6",
		},
	],
});

app.post("/webhook", isValidClickupWebhook, (req, res) => {
	// Only reached for valid webhooks. req.body holds the parsed payload.
	console.log("Received a valid ClickUp webhook:", req.body.event);
	res.sendStatus(200);
});

app.listen(3000, () => console.log("The server is now live"));
```

### TypeScript

```ts
import express from "express";
import { clickupWebhook, type ClickupMiddlewareConfig } from "express-clickup";

const config: ClickupMiddlewareConfig = {
	webhooks: [{ id: "689a169-...", secret: "f7bc83f..." }],
};

const app = express();
app.post("/webhook", clickupWebhook(config), (req, res) => res.sendStatus(200));
```

### Already using a body parser?

If a body parser runs before this middleware, it drains the request stream. Preserve the
raw bytes so the signature can still be verified:

```js
app.use(
	express.json({
		verify: (req, _res, buf) => {
			req.rawBody = buf;
		},
	}),
);
```

`express.raw()` (a `Buffer` body) is also detected automatically.

## Options

| Option            | Type               | Default         | Description                                                       |
| ----------------- | ------------------ | --------------- | ----------------------------------------------------------------- |
| `webhooks`        | `ClickupWebhook[]` | —               | Webhooks to accept. Each has an `id` and a `secret`.              |
| `headerSignature` | `string`           | `'x-signature'` | Header carrying the signature.                                    |
| `limit`           | `number`           | `1048576`       | Max raw body size (bytes) when reading the stream; `413` if over. |

### Responses on rejection

| Status | Meaning                                                                  |
| ------ | ------------------------------------------------------------------------ |
| `400`  | Body is not valid JSON.                                                  |
| `401`  | Missing signature header, unknown `webhook_id`, or signature mismatch.   |
| `413`  | Raw body exceeded `limit`.                                               |
| `500`  | A body parser drained the stream first without preserving the raw bytes. |

## Framework-agnostic verification

The signature helpers are exported for use outside Express (Fastify, raw `http`, tests):

```ts
import { verifyClickupWebhook, signClickupWebhook } from "express-clickup";

const ok = verifyClickupWebhook(rawBody, signatureHeader, secret); // boolean, constant-time
const signature = signClickupWebhook(rawBody, secret); // hex HMAC-SHA256
```

`rawBody` may be a `string` or `Buffer` and must be the exact bytes received.

## Migrating from v2

- **Success no longer sends `200`.** The middleware calls `next()`; your handler responds.
- **Verification is over the raw bytes**, not `JSON.stringify(req.body)` — mount the
  middleware before body parsers, or capture `req.rawBody` (see above).
- **The event-type allowlist was removed.** Any event with a valid signature passes; the
  signature is the security boundary. Filter on `req.body.event` in your handler if needed.
- **Node 24+** and dual ESM/CJS output.

## Disclaimer

This package is **unofficial** and is not endorsed by or affiliated with ClickUp or its
subsidiaries.
