import type { IncomingMessage } from "node:http";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { verifyClickupWebhook } from "./core";
import { BodyTooLargeError, readRawBody } from "./read-body";
import type { ClickupMiddlewareConfig } from "./types";

const DEFAULT_HEADER = "x-signature";
const DEFAULT_LIMIT = 1024 * 1024; // 1 MiB

type ParsedRequest = Request & { rawBody?: Buffer | string };

/**
 * Resolve the raw request bytes, preferring anything captured upstream before
 * reading the stream directly.
 *
 * @param req Incoming request (may carry a captured `rawBody` or a Buffer body)
 * @param limit Max bytes to buffer when reading the stream
 * @returns The raw body, or `undefined` if a parser already drained the stream
 */
async function resolveRawBody(
	req: ParsedRequest,
	limit: number,
): Promise<Buffer | string | undefined> {
	if (req.rawBody != null) return req.rawBody; // e.g. express.json({ verify })
	if (Buffer.isBuffer(req.body)) return req.body; // express.raw()
	// readableEnded is the official Node signal that a parser already drained the stream.
	if (req.readableEnded) return undefined;
	return readRawBody(req as unknown as IncomingMessage, limit);
}

/**
 * Validate required config at setup so JS consumers fail fast with a clear error.
 *
 * @param config Middleware configuration to validate
 * @throws {TypeError} When `config` or a webhook entry is missing required fields
 */
function validateConfig(config: ClickupMiddlewareConfig): void {
	if (!config || typeof config !== "object") {
		throw new TypeError("clickupWebhook: a config object is required");
	}
	if (!Array.isArray(config.webhooks)) {
		throw new TypeError("clickupWebhook: config.webhooks must be an array");
	}
	for (const webhook of config.webhooks) {
		if (typeof webhook?.id !== "string" || typeof webhook?.secret !== "string") {
			throw new TypeError("clickupWebhook: each webhook requires a string id and secret");
		}
	}
}

/**
 * Create an Express middleware that validates incoming ClickUp webhooks.
 *
 * Reads the raw body itself, verifies the  signature and assigns the parsed payload to `req.body` if none is present.
 *
 * @param config Middleware configuration
 * @returns Express request handler
 * @throws {TypeError} When `config` or a webhook entry is missing required fields
 */
export function clickupWebhook(config: ClickupMiddlewareConfig): RequestHandler {
	validateConfig(config);

	const headerName = config.headerSignature ?? DEFAULT_HEADER;
	const { webhooks } = config;
	const limit = config.limit ?? DEFAULT_LIMIT;

	async function handle(req: Request, res: Response, next: NextFunction): Promise<void> {
		let rawBody: Buffer | string | undefined;
		try {
			rawBody = await resolveRawBody(req as ParsedRequest, limit);
		} catch (err) {
			res.sendStatus(err instanceof BodyTooLargeError ? 413 : 400);
			return;
		}

		if (rawBody == null) {
			res.sendStatus(500);
			return;
		}

		const signature = req.get(headerName);
		if (!signature) {
			res.sendStatus(401);
			return;
		}

		const text = typeof rawBody === "string" ? rawBody : rawBody.toString("utf8");
		let payload: { webhook_id?: string };
		try {
			payload = JSON.parse(text);
		} catch {
			res.sendStatus(400);
			return;
		}

		const webhook = webhooks.find((w) => w.id === payload?.webhook_id);
		if (!webhook) {
			res.sendStatus(401);
			return;
		}

		if (!verifyClickupWebhook(rawBody, signature, webhook.secret)) {
			res.sendStatus(401);
			return;
		}

		// Expose the parsed payload to downstream handlers, but only when no parser
		// produced a usable object
		if (req.body === undefined || Buffer.isBuffer(req.body)) {
			req.body = payload;
		}
		next();
	}

	return (req, res, next) => {
		handle(req, res, next).catch(next);
	};
}
