import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const data = await req.formData();
  const file = data.get("file") as File | null;

  if (!file) {
    return NextResponse.json({ ok: false, message: "缺少文件" }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    file: {
      name: file.name,
      size: file.size,
      type: file.type,
    },
    message: "上传接口已联通（当前为占位实现）",
  });
}
