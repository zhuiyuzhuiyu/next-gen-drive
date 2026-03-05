import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const prismaLogLevel = process.env.PRISMA_LOG_LEVEL;
const devLogs: Prisma.LogLevel[] = ["query", "warn", "error"];
const databaseUrl = process.env.DATABASE_URL;

const adapter = databaseUrl ? new PrismaPg({ connectionString: databaseUrl }) : undefined;

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log:
      prismaLogLevel === "verbose"
        ? devLogs
        : process.env.NODE_ENV === "development"
          ? (["warn", "error"] as Prisma.LogLevel[])
          : (["error"] as Prisma.LogLevel[]),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
