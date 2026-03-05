import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const prismaLogLevel = process.env.PRISMA_LOG_LEVEL;
const devLogs = ["query", "warn", "error"] as const;

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      prismaLogLevel === "verbose"
        ? devLogs
        : process.env.NODE_ENV === "development"
          ? ["warn", "error"]
          : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
