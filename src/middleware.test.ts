import { Readable } from "node:stream";
import type { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { clickupWebhook } from "./middleware";

/** A request stream that errors as soon as it is read, mimicking a dropped socket. */
function failingRequest(): Request {
	const stream = new Readable({
		read() {
			this.destroy(new Error("socket blew up"));
		},
	});
	return Object.assign(stream, { get: () => undefined, body: undefined }) as unknown as Request;
}

describe("clickupWebhook config validation", () => {
	const validWebhook = { id: "id", secret: "s" };

	it("throws when config is missing", () => {
		expect(() => clickupWebhook(undefined as never)).toThrow(TypeError);
	});

	it("throws when config is not an object", () => {
		expect(() => clickupWebhook("nope" as never)).toThrow(TypeError);
	});

	it("throws when webhooks is not an array", () => {
		expect(() => clickupWebhook({ webhooks: undefined } as never)).toThrow(
			"config.webhooks must be an array",
		);
	});

	it("throws when a webhook entry is missing", () => {
		expect(() => clickupWebhook({ webhooks: [null] } as never)).toThrow(TypeError);
	});

	it("throws when a webhook id is not a string", () => {
		expect(() => clickupWebhook({ webhooks: [{ id: 1, secret: "s" }] } as never)).toThrow(
			"string id and secret",
		);
	});

	it("throws when a webhook secret is not a string", () => {
		expect(() => clickupWebhook({ webhooks: [{ id: "a", secret: 1 }] } as never)).toThrow(
			"string id and secret",
		);
	});

	it("accepts a valid config", () => {
		expect(() => clickupWebhook({ webhooks: [validWebhook] })).not.toThrow();
	});
});

describe("clickupWebhook (unit)", () => {
	it("responds 400 when reading the request stream fails", async () => {
		const res = { sendStatus: vi.fn() } as unknown as Response;
		const next = vi.fn() as unknown as NextFunction;

		clickupWebhook({ webhooks: [{ id: "x", secret: "s" }] })(failingRequest(), res, next);

		await vi.waitFor(() => expect(res.sendStatus).toHaveBeenCalledWith(400));
		expect(next).not.toHaveBeenCalled();
	});
});
