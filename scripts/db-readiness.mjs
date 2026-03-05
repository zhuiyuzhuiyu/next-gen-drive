import "dotenv/config";
import { execFileSync, execSync } from "node:child_process";

const startedAt = Date.now();

function resolvePsqlBinary() {
  if (process.env.PSQL_BIN) return process.env.PSQL_BIN;

  try {
    return execSync("command -v psql", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    throw new Error("psql not found in PATH; set PSQL_BIN to the psql executable");
  }
}

try {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error("DATABASE_URL is not set");

  const psql = resolvePsqlBinary();
  const u = new URL(rawUrl);
  u.searchParams.delete("schema");
  const psqlUrl = u.toString();

  const output = execFileSync(psql, [psqlUrl, "-t", "-A", "-c", "select current_database(), current_user;"], {
    stdio: ["ignore", "pipe", "pipe"],
  })
    .toString()
    .trim();

  const [dbName, dbUser] = output.split("|");

  console.log(
    JSON.stringify(
      {
        ok: true,
        engine: "postgresql",
        database: "reachable",
        dbName: dbName || null,
        dbUser: dbUser || null,
        latencyMs: Date.now() - startedAt,
      },
      null,
      2
    )
  );
  process.exitCode = 0;
} catch (error) {
  console.error(
    JSON.stringify(
      {
        ok: false,
        engine: "postgresql",
        database: "unreachable",
        latencyMs: Date.now() - startedAt,
        message: error instanceof Error ? error.message : "DB readiness check failed",
      },
      null,
      2
    )
  );
  process.exitCode = 1;
}
