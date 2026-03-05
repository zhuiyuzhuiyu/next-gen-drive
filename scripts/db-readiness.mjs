import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const startedAt = Date.now();

try {
  const rows = await prisma.$queryRaw`
    SELECT current_database() AS db_name, current_user AS db_user
  `;

  const row = rows?.[0] ?? {};
  const payload = {
    ok: true,
    engine: "postgresql",
    database: "reachable",
    dbName: row.db_name ?? null,
    dbUser: row.db_user ?? null,
    latencyMs: Date.now() - startedAt,
  };

  console.log(JSON.stringify(payload, null, 2));
  process.exitCode = 0;
} catch (error) {
  const payload = {
    ok: false,
    engine: "postgresql",
    database: "unreachable",
    latencyMs: Date.now() - startedAt,
    message: error instanceof Error ? error.message : "DB readiness check failed",
  };

  console.error(JSON.stringify(payload, null, 2));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
