import { defineConfig } from "tsdown";

export default defineConfig({
	entry: ["src/index.ts"],
	format: ["esm", "cjs"],
	dts: true,
	clean: true,
	outDir: "dist",
	target: "node24",
	// Generate and own package.json's exports/main/module/types from the build output.
	exports: true,
});
