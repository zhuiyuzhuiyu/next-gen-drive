"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type AccessResult = {
  file: {
    id: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    updatedAt: string;
  };
  access: {
    token: string;
    allowDownload: boolean;
  };
  note: string;
};

function formatSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

export default function SharePage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AccessResult | null>(null);

  async function verifyAccess() {
    if (!token) return;
    setLoading(true);
    setError(null);

    const res = await fetch(`/api/shares/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "访问失败");
      setResult(null);
      setLoading(false);
      return;
    }

    setResult(data as AccessResult);
    setLoading(false);
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-gradient-to-br from-sky-50 via-indigo-50 to-violet-100 px-4 py-12">
      <Card className="rounded-2xl border-indigo-100 bg-white/90 shadow-lg">
        <CardHeader>
          <CardTitle>Next-Gen 分享访问</CardTitle>
          <CardDescription>输入分享密码后查看文件信息（首版）</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            type="password"
            placeholder="分享密码（无密码可留空）"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button className="bg-gradient-to-r from-blue-600 to-violet-600 text-white" onClick={() => void verifyAccess()} disabled={loading}>
            {loading ? "校验中..." : "访问分享"}
          </Button>

          {error ? <p className="text-sm text-red-600">{error}</p> : null}

          {result ? (
            <div className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-sky-50 p-3 text-sm">
              <p className="font-medium">{result.file.name}</p>
              <p className="mt-1 text-slate-600">{result.file.mimeType} · {formatSize(result.file.sizeBytes)}</p>
              <p className="text-slate-600">可下载：{result.access.allowDownload ? "是" : "否"}</p>
              <p className="mt-2 text-xs text-slate-500">{result.note}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`/api/files/${result.file.id}/preview`}
                  target="_blank"
                  className="inline-flex rounded-md border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700"
                >
                  查看预览信息
                </a>
                {result.access.allowDownload ? (
                  <a
                    href={`/api/files/${result.file.id}/download?shareToken=${result.access.token}`}
                    className="inline-flex rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    下载文件
                  </a>
                ) : (
                  <p className="mt-2 text-xs text-amber-600">此分享不允许下载</p>
                )}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
