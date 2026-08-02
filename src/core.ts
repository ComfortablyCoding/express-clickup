import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Compute the hex HMAC-SHA256 of a raw body, keyed with the webhook secret.
 *
 * @param rawBody Raw request body, exactly as received
 * @param secret Webhook secret
 * @returns Hex-encoded signature
 */
export function signClickupWebhook(rawBody: string | Buffer, secret: string): string {
	return createHmac("sha256", secret).update(rawBody).digest("hex");
}

/**
 * Verify a ClickUp signature against a raw body in constant time.
 *
 * @param rawBody Raw request body, exactly as received
 * @param signature Signature supplied in the request header
 * @param secret Webhook secret
 * @returns `true` when the signature is valid
 */
export function verifyClickupWebhook(
	rawBody: string | Buffer,
	signature: string,
	secret: string,
): boolean {
	const provided = Buffer.from(signature);
	const computed = Buffer.from(signClickupWebhook(rawBody, secret));
	// timingSafeEqual throws on length mismatch, so guard first.
	return provided.length === computed.length && timingSafeEqual(provided, computed);
}
