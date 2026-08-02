import { describe, expect, it } from "vitest";
import { signClickupWebhook, verifyClickupWebhook } from "./core";

const SECRET = "super-secret";
const BODY = JSON.stringify({ webhook_id: "abc", event: "taskCreated" });

describe("signClickupWebhook", () => {
	it("is deterministic for the same input", () => {
		expect(signClickupWebhook(BODY, SECRET)).toBe(signClickupWebhook(BODY, SECRET));
	});

	it("treats a string and its Buffer equivalently", () => {
		expect(signClickupWebhook(BODY, SECRET)).toBe(signClickupWebhook(Buffer.from(BODY), SECRET));
	});

	it("produces a 64-character hex sha256 digest", () => {
		expect(signClickupWebhook(BODY, SECRET)).toMatch(/^[0-9a-f]{64}$/);
	});

	it("changes when the secret changes", () => {
		expect(signClickupWebhook(BODY, SECRET)).not.toBe(signClickupWebhook(BODY, "other-secret"));
	});
});

describe("verifyClickupWebhook", () => {
	const signature = signClickupWebhook(BODY, SECRET);

	it("accepts a valid signature", () => {
		expect(verifyClickupWebhook(BODY, signature, SECRET)).toBe(true);
	});

	it("accepts a valid signature over a Buffer body", () => {
		expect(verifyClickupWebhook(Buffer.from(BODY), signature, SECRET)).toBe(true);
	});

	it("rejects a wrong secret", () => {
		expect(verifyClickupWebhook(BODY, signature, "wrong-secret")).toBe(false);
	});

	it("rejects a tampered body", () => {
		expect(verifyClickupWebhook(`${BODY} `, signature, SECRET)).toBe(false);
	});

	it("rejects an unequal-length signature without throwing", () => {
		expect(verifyClickupWebhook(BODY, "deadbeef", SECRET)).toBe(false);
	});

	it("rejects an equal-length but different signature (case-sensitive hex)", () => {
		expect(verifyClickupWebhook(BODY, signature.toUpperCase(), SECRET)).toBe(false);
	});
});
