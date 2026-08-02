import type { IncomingMessage } from "node:http";

/** Raised when a request body exceeds the configured byte `limit`. */
export class BodyTooLargeError extends Error {
	/** @param limit The byte limit that was exceeded */
	constructor(public readonly limit: number) {
		super(`Request body exceeds the ${limit} byte limit`);
		this.name = "BodyTooLargeError";
	}
}

/**
 * Buffer a request stream into its raw bytes.
 *
 * @param req Incoming request stream
 * @param limit Max bytes to buffer before rejecting with {@link BodyTooLargeError}
 */
export function readRawBody(req: IncomingMessage, limit: number): Promise<Buffer> {
	return new Promise<Buffer>((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;

		const cleanup = () => {
			req.off("data", onData);
			req.off("end", onEnd);
			req.off("error", onError);
		};

		const onData = (chunk: Buffer | string) => {
			const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
			size += buf.length;
			if (size > limit) {
				cleanup();
				reject(new BodyTooLargeError(limit));
				return;
			}
			chunks.push(buf);
		};

		const onEnd = () => {
			cleanup();
			resolve(Buffer.concat(chunks));
		};

		const onError = (err: Error) => {
			cleanup();
			reject(err);
		};

		req.on("data", onData);
		req.on("end", onEnd);
		req.on("error", onError);
	});
}
