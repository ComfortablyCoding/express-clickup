import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { BodyTooLargeError, readRawBody } from "./read-body";

function streamOf(chunks: Array<string | Buffer>): IncomingMessage {
	return Readable.from(chunks) as unknown as IncomingMessage;
}

describe("readRawBody", () => {
	it("buffers a stream into its exact bytes", async () => {
		const body = await readRawBody(streamOf(["hello ", "world"]), 1024);
		expect(body.toString("utf8")).toBe("hello world");
	});

	it("coerces string chunks into a Buffer", async () => {
		const body = await readRawBody(streamOf(["abc"]), 1024);
		expect(Buffer.isBuffer(body)).toBe(true);
	});

	it("handles an empty body", async () => {
		const body = await readRawBody(streamOf([]), 1024);
		expect(body).toHaveLength(0);
	});

	it("rejects a body that exceeds the limit", async () => {
		await expect(readRawBody(streamOf(["0123456789"]), 4)).rejects.toBeInstanceOf(
			BodyTooLargeError,
		);
	});

	it("exposes the configured limit on the error", async () => {
		await expect(readRawBody(streamOf(["0123456789"]), 4)).rejects.toMatchObject({ limit: 4 });
	});

	it("rejects when the stream errors", async () => {
		const failing = new Readable({
			read() {
				this.destroy(new Error("boom"));
			},
		});
		await expect(readRawBody(failing as unknown as IncomingMessage, 1024)).rejects.toThrow("boom");
	});
});
