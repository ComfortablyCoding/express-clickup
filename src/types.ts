export interface ClickupWebhook {
	/** Webhook id, matched against the payload's `webhook_id`. */
	id: string;
	/** Webhook secret used to verify the signature. */
	secret: string;
}

export interface ClickupMiddlewareConfig {
	/** Webhooks to accept. */
	webhooks: ClickupWebhook[];
	/** Header carrying the signature. @default 'x-signature' */
	headerSignature?: string;
	/** Max raw body size in bytes when reading the stream; `413` if exceeded. @default 1048576 */
	limit?: number;
}
