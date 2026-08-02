import type { Express } from "express";
import express4 from "express4";
import express5 from "express5";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { signClickupWebhook } from "../src/core";
import { clickupWebhook } from "../src/middleware";
import type { ClickupMiddlewareConfig } from "../src/types";

const WEBHOOK_ID = "7689a169-a000-4985-8676-6902b96d6627";
const SECRET = "secret";

const runtimes = [
	{ name: "express@4", express: express4 },
	{ name: "express@5", express: express5 },
] as const;

type Parser = "none" | "json" | "json-verify" | "json-verify-string" | "raw";

for (const { name, express } of runtimes) {
	describe(`clickupWebhook (${name})`, () => {
		function buildApp(
			options: { config?: ClickupMiddlewareConfig; parser?: Parser } = {},
		): Express {
			const config = options.config ?? { webhooks: [{ id: WEBHOOK_ID, secret: SECRET }] };
			const app = express();

			if (options.parser === "json") {
				app.use(express.json());
			} else if (options.parser === "json-verify") {
				app.use(
					express.json({
						verify: (req: { rawBody?: Buffer }, _res: unknown, buf: Buffer) => {
							req.rawBody = buf;
						},
					}),
				);
			} else if (options.parser === "json-verify-string") {
				app.use(
					express.json({
						verify: (req: { rawBody?: string }, _res: unknown, buf: Buffer) => {
							req.rawBody = buf.toString("utf8");
						},
					}),
				);
			} else if (options.parser === "raw") {
				app.use(express.raw({ type: () => true }));
			}

			app.post(
				"/webhook",
				clickupWebhook(config),
				(req: { body?: { event?: string } }, res: { json: (b: unknown) => void }) => {
					res.json({ ok: true, event: req.body?.event });
				},
			);

			return app;
		}

		function post(
			app: Express,
			options: {
				body?: unknown;
				raw?: string;
				secret?: string;
				signature?: string | null;
				header?: string;
			} = {},
		) {
			const raw = options.raw ?? JSON.stringify(options.body ?? {});
			const header = options.header ?? "X-Signature";
			const req = request(app).post("/webhook").set("Content-Type", "application/json");

			if (options.signature !== null) {
				const signature = options.signature ?? signClickupWebhook(raw, options.secret ?? SECRET);
				req.set(header, signature);
			}

			return req.send(raw);
		}

		it("validates and forwards a webhook when it reads the body itself", async () => {
			const res = await post(buildApp(), {
				body: { webhook_id: WEBHOOK_ID, event: "taskCreated" },
			});
			expect(res.status).toBe(200);
			// The downstream handler ran and responded — proves next() is called and no double-send.
			expect(res.body).toEqual({ ok: true, event: "taskCreated" });
		});

		it("uses a raw body captured by express.json({ verify })", async () => {
			const res = await post(buildApp({ parser: "json-verify" }), {
				body: { webhook_id: WEBHOOK_ID, event: "taskUpdated" },
			});
			expect(res.status).toBe(200);
			expect(res.body).toEqual({ ok: true, event: "taskUpdated" });
		});

		it("uses a string rawBody captured upstream", async () => {
			const res = await post(buildApp({ parser: "json-verify-string" }), {
				body: { webhook_id: WEBHOOK_ID, event: "taskUpdated" },
			});
			expect(res.status).toBe(200);
			expect(res.body).toEqual({ ok: true, event: "taskUpdated" });
		});

		it("uses a Buffer body from express.raw()", async () => {
			const res = await post(buildApp({ parser: "raw" }), {
				body: { webhook_id: WEBHOOK_ID, event: "taskDeleted" },
			});
			expect(res.status).toBe(200);
			expect(res.body).toEqual({ ok: true, event: "taskDeleted" });
		});

		it("returns 401 when the signature header is missing", async () => {
			const res = await post(buildApp(), {
				body: { webhook_id: WEBHOOK_ID, event: "taskCreated" },
				signature: null,
			});
			expect(res.status).toBe(401);
		});

		it("returns 400 when the body is not valid JSON", async () => {
			const res = await post(buildApp(), { raw: "not-json", signature: "anything" });
			expect(res.status).toBe(400);
		});

		it("returns 401 when the webhook_id is unknown", async () => {
			const res = await post(buildApp(), {
				body: { webhook_id: "unknown-id", event: "taskCreated" },
			});
			expect(res.status).toBe(401);
		});

		it("returns 401 when the signature does not match", async () => {
			const res = await post(buildApp(), {
				body: { webhook_id: WEBHOOK_ID, event: "taskCreated" },
				signature: "f".repeat(64),
			});
			expect(res.status).toBe(401);
		});

		it("returns 413 when the body exceeds the limit", async () => {
			const app = buildApp({
				config: { webhooks: [{ id: WEBHOOK_ID, secret: SECRET }], limit: 32 },
			});
			const res = await post(app, {
				body: { webhook_id: WEBHOOK_ID, event: "taskCreated", padding: "x".repeat(200) },
			});
			expect(res.status).toBe(413);
		});

		it("returns 500 when a body parser drained the stream without keeping raw bytes", async () => {
			const res = await post(buildApp({ parser: "json" }), {
				body: { webhook_id: WEBHOOK_ID, event: "taskCreated" },
			});
			expect(res.status).toBe(500);
		});

		it("honors a custom signature header", async () => {
			const app = buildApp({
				config: {
					webhooks: [{ id: WEBHOOK_ID, secret: SECRET }],
					headerSignature: "x-clickup-signature",
				},
			});
			const res = await post(app, {
				body: { webhook_id: WEBHOOK_ID, event: "taskCreated" },
				header: "X-Clickup-Signature",
			});
			expect(res.status).toBe(200);
		});

		it("selects the correct secret across multiple webhooks", async () => {
			const app = buildApp({
				config: {
					webhooks: [
						{ id: "first", secret: "first-secret" },
						{ id: WEBHOOK_ID, secret: SECRET },
					],
				},
			});
			const res = await post(app, {
				body: { webhook_id: WEBHOOK_ID, event: "taskCreated" },
				secret: SECRET,
			});
			expect(res.status).toBe(200);
		});
	});
}
