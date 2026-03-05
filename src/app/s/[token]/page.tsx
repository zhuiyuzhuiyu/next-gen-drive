"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { BadgeCheck, LockKeyhole, ShieldAlert } from "lucide-react";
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
    expiresAt?: string | null;
    accessCount?: number;
    lastAccessAt?: string | null;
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
      if (data?.error === "invalid_password") setError("密码错误，请重试");
      else if (data?.error === "share_locked_temporarily") setError("输入错误过多，链接暂时锁定");
      else if (data?.error === "share_expired") setError("分享已过期");
      else setError("无法访问该分享链接");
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
          <CardTitle className="flex items-center gap-2"><LockKeyhole className="size-4" /> Next-Gen 分享访问</CardTitle>
          <CardDescription>输入密码后访问文件（含锁定与时效保护）</CardDescription>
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

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <p className="flex items-center gap-2"><ShieldAlert className="size-4" /> {error}</p>
            </div>
          ) : null}

          {result ? (
            <div className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50 to-sky-50 p-3 text-sm">
              <p className="flex items-center gap-2 font-medium"><BadgeCheck className="size-4 text-emerald-600" /> {result.file.name}</p>
              <p className="mt-1 text-slate-600">{result.file.mimeType} · {formatSize(result.file.sizeBytes)}</p>
              <p className="text-slate-600">可下载：{result.access.allowDownload ? "是" : "否"}</p>
              {result.access.expiresAt ? <p className="text-slate-600">到期：{new Date(result.access.expiresAt).toLocaleString()}</p> : <p className="text-slate-600">到期：永久</p>}
              <p className="text-slate-600">累计访问：{result.access.accessCount ?? 0} 次</p>
              <p className="text-slate-600">最近访问：{result.access.lastAccessAt ? new Date(result.access.lastAccessAt).toLocaleString() : "首次访问"}</p>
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
