import { spawn } from "node:child_process";

function run(command, args, { stdio = "inherit", env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio,
      env,
      shell: process.platform === "win32",
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${command} ${args.join(" ")} exited with code ${code}`));
    });
  });
}

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runReadinessCheck({ retries, delayMs }) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await run("node", ["scripts/db-readiness.mjs"]);
      console.log(`[startup] database ready on attempt ${attempt}/${retries}`);
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[startup] database readiness failed on attempt ${attempt}/${retries}: ${message}`);

      if (attempt < retries) {
        await wait(delayMs);
      }
    }
  }

  throw new Error(`[startup] database not ready after ${retries} attempts`);
}

async function main() {
  const retries = Number(process.env.DB_READINESS_RETRIES ?? 6);
  const delayMs = Number(process.env.DB_READINESS_DELAY_MS ?? 2000);

  console.log("[startup] running prisma migrate deploy...");
  await run("npx", ["prisma", "migrate", "deploy"]);

  console.log("[startup] checking database readiness...");
  await runReadinessCheck({ retries, delayMs });

  console.log("[startup] starting next server...");
  await run("npx", ["next", "start"]);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[startup] fatal: ${message}`);
  process.exitCode = 1;
});
