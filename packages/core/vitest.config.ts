import { defineConfig } from "vitest/config";

// Tests share one Postgres database, so files run one at a time.
export default defineConfig({ test: { fileParallelism: false, testTimeout: 30_000, hookTimeout: 60_000 } });
