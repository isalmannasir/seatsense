import { execSync } from "node:child_process";

export default function globalSetup() {
  execSync("pnpm --filter @seatsense/core seed", { stdio: "inherit", env: { ...process.env, DATABASE_URL: process.env["DATABASE_URL"] ?? "postgresql://ss:ss@localhost:5432/seatsense" } });
}
