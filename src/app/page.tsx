"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CloudUpload, Database, HardDriveDownload, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";

type DriveFile = {
  id: string;
  name: string;
  type: string;
  size: number;
  updatedAt: string;
  folder: string;
  status: string;
};

type DashboardSummary = {
  totalFiles: number;
  totalSizeBytes: number;
  activeFiles: number;
  trashFiles: number;
};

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
  const [filesLoading, setFilesLoading] = useState(true);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadState, setUploadState] = useState<UploadState | null>(null);

  useEffect(() => {
    async function bootstrap() {
      setFilesLoading(true);
      setFilesError(null);

      try {
        const [filesRes, summaryRes] = await Promise.all([fetch("/api/files"), fetch("/api/dashboard/summary")]);

        if (!filesRes.ok) {
          throw new Error("文件列表拉取失败");
        }

        const filesData = await filesRes.json();
        setFiles(filesData.files ?? []);

        if (summaryRes.ok) {
          const summaryData = await summaryRes.json();
          setSummary(summaryData.summary ?? null);
        }
      } catch (error) {
        setFilesError(error instanceof Error ? error.message : "加载失败");
      } finally {
        setFilesLoading(false);
      }
    }

    void bootstrap();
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
      void window.location.reload();
    }, 300);
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-100 via-white to-slate-100 px-4 py-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-3xl border border-slate-200/80 bg-white/80 p-6 shadow-sm backdrop-blur">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500">Next-Gen Drive · MVP 01</p>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900">个人云盘工作台</h1>
              <p className="mt-1 text-sm text-slate-600">统一布局 + 上传主链路 + 文件检索 + PostgreSQL 实时数据</p>
            </div>
            <Badge className="w-fit rounded-full bg-slate-900 px-3 py-1 text-white hover:bg-slate-900">可演示版本</Badge>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <Card className="rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription>总文件数</CardDescription>
              <CardTitle>{summary?.totalFiles ?? "--"}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription>有效文件</CardDescription>
              <CardTitle>{summary?.activeFiles ?? "--"}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription>回收站</CardDescription>
              <CardTitle>{summary?.trashFiles ?? "--"}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader className="pb-2">
              <CardDescription>已用空间</CardDescription>
              <CardTitle>{summary ? formatSize(summary.totalSizeBytes) : "--"}</CardTitle>
            </CardHeader>
          </Card>
        </section>

        <section className="grid gap-5 lg:grid-cols-5">
          <Card className="rounded-2xl lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CloudUpload className="size-4" /> 上传中心
              </CardTitle>
              <CardDescription>分片会话演示（Route Handlers）</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input type="file" onChange={onUpload} />
              {uploading && <Progress value={progress} />}
              {uploadState ? (
                <div className="rounded-xl border bg-slate-50 p-3 text-xs text-slate-600">
                  <p>会话 {uploadState.id}</p>
                  <p className="mt-1">状态 {uploadState.status} · {uploadState.uploadedChunks}/{uploadState.totalChunks}</p>
                  <ul className="mt-2 space-y-1">
                    {uploadState.steps.slice(-4).map((step) => (
                      <li key={`${step.at}-${step.message}`}>[{new Date(step.at).toLocaleTimeString()}] {step.message}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed p-4 text-xs text-slate-500">未开始上传，选择一个文件触发分片流程。</p>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl lg:col-span-3">
            <CardHeader className="gap-3 md:flex-row md:items-center md:justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <HardDriveDownload className="size-4" /> 文件浏览
              </CardTitle>
              <div className="relative w-full md:w-72">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
                <Input className="pl-9" placeholder="搜索文件名 / 目录" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </CardHeader>
            <CardContent>
              {filesLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                  ))}
                </div>
              ) : filesError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
                  <p className="flex items-center gap-2 font-medium"><AlertTriangle className="size-4" /> 文件加载失败</p>
                  <p className="mt-1 text-xs">{filesError}</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">暂无匹配文件（empty state）</div>
              ) : (
                <div className="space-y-2">
                  {filtered.map((file) => (
                    <div key={file.id} className="flex flex-col gap-2 rounded-xl border bg-white p-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium text-slate-900">{file.name}</p>
                        <p className="text-xs text-slate-500">{file.folder} · {file.updatedAt}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{file.type}</Badge>
                        <Badge variant={file.status === "active" ? "secondary" : "outline"}>{file.status}</Badge>
                        <span className="text-sm text-slate-600">{formatSize(file.size)}</span>
                        <Button size="sm" variant="outline">分享</Button>
                        <Button size="sm">预览</Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="rounded-2xl border bg-white p-4 text-xs text-slate-500">
          <p className="flex items-center gap-2 font-medium text-slate-700"><Database className="size-4" /> 状态覆盖：loading / empty / error / success</p>
          <p className="mt-1">下一步接入 S3 实际分片上传与文件预览链路。</p>
        </section>
      </div>
    </main>
  );
}
