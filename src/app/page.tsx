"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { DriveFile } from "@/types/file";

type UploadState = {
  id: string;
  status: "initialized" | "uploading" | "completed";
  uploadedChunks: number;
  totalChunks: number;
  steps: Array<{ at: string; message: string }>;
};

function formatSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

export default function Home() {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadState, setUploadState] = useState<UploadState | null>(null);

  useEffect(() => {
    fetch("/api/files")
      .then((res) => res.json())
      .then((data) => setFiles(data.files ?? []));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.name.toLowerCase().includes(q) || f.folder.toLowerCase().includes(q));
  }, [files, query]);

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setProgress(0);

    const initRes = await fetch("/api/uploads/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: file.name, fileSize: file.size }),
    });

    const initData = await initRes.json();
    const session = initData?.session as UploadState;
    if (!session?.id) {
      setUploading(false);
      return;
    }

    setUploadState(session);

    for (let i = 0; i < session.totalChunks; i += 1) {
      const chunkRes = await fetch(`/api/uploads/${session.id}/chunk`, { method: "POST" });
      const chunkData = await chunkRes.json();
      const latest = chunkData?.session as UploadState;
      if (!latest) break;
      setUploadState(latest);
      setProgress(Math.round((latest.uploadedChunks / latest.totalChunks) * 100));
      await new Promise((resolve) => setTimeout(resolve, 120));
    }

    const completeRes = await fetch(`/api/uploads/${session.id}/complete`, { method: "POST" });
    const completeData = await completeRes.json();
    const done = completeData?.session as UploadState;
    if (done) {
      setUploadState(done);
      setProgress(100);
    }

    setTimeout(() => {
      setUploading(false);
    }, 300);
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold">Next-Gen 个人云盘</h1>
            <p className="text-sm text-slate-500">V1 核心页（文件列表 / 搜索 / 分片上传状态留痕）</p>
          </div>
          <Badge variant="secondary">A 可验收链路</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>上传文件</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input type="file" onChange={onUpload} />
            {uploading && <Progress value={progress} />}
            {uploadState && (
              <div className="rounded-md border bg-white p-3 text-xs text-slate-600">
                <p>
                  会话：{uploadState.id} · 状态：{uploadState.status} · 进度：{uploadState.uploadedChunks}/
                  {uploadState.totalChunks}
                </p>
                <ul className="mt-2 space-y-1">
                  {uploadState.steps.slice(-5).map((step) => (
                    <li key={`${step.at}-${step.message}`}>
                      [{new Date(step.at).toLocaleTimeString()}] {step.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-slate-500">已接通分片上传会话 API（演示版：服务端内存存储）</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <CardTitle>文件列表</CardTitle>
            <Input
              className="w-full md:w-64"
              placeholder="搜索文件名 / 文件夹"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {filtered.map((file) => (
                <div
                  key={file.id}
                  className="flex flex-col gap-2 rounded-md border bg-white p-3 md:flex-row md:items-center md:justify-between"
                >
                  <div>
                    <p className="font-medium">{file.name}</p>
                    <p className="text-xs text-slate-500">
                      {file.folder} · {file.updatedAt}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{file.type}</Badge>
                    <span className="text-sm text-slate-600">{formatSize(file.size)}</span>
                    <Button size="sm" variant="outline">
                      分享
                    </Button>
                    <Button size="sm">预览</Button>
                  </div>
                </div>
              ))}
              {filtered.length === 0 && <p className="py-8 text-center text-sm text-slate-500">没有匹配文件</p>}
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
