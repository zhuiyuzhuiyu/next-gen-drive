import { NextResponse } from "next/server";
import { mockFiles } from "@/lib/mock-files";

export async function GET() {
  return NextResponse.json({ files: mockFiles });
}
