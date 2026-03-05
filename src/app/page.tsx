"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CloudUpload, Database, Eye, HardDriveDownload, Link2, Search, Trash2, RotateCcw } from "lucide-react";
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

type PreviewData = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  previewType: string;
  canPreview: boolean;
  source: string;
  note: string;
  updatedAt: string;
};

type ShareItem = {
  id: string;
  token: string;
  url: string;
  isActive: boolean;
  allowDownload: boolean;
  expiresAt: string | null;
  file: { id: string; name: string };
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
  const [statusFilter, setStatusFilter] = useState<"active" | "trashed" | "all">("active");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadState, setUploadState] = useState<UploadState | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [lastShareUrl, setLastShareUrl] = useState<string | null>(null);
  const [shares, setShares] = useState<ShareItem[]>([]);

  async function loadData(filter: "active" | "trashed" | "all", keyword: string) {
    setFilesLoading(true);
    setFilesError(null);

    try {
      const search = new URLSearchParams({ status: filter });
      if (keyword.trim()) search.set("q", keyword.trim());

      const [filesRes, summaryRes, sharesRes] = await Promise.all([
        fetch(`/api/files?${search.toString()}`),
        fetch("/api/dashboard/summary"),
        fetch("/api/shares"),
      ]);

      if (!filesRes.ok) {
        throw new Error("文件列表拉取失败");
      }

      const filesData = await filesRes.json();
      setFiles(filesData.files ?? []);

      if (summaryRes.ok) {
        const summaryData = await summaryRes.json();
        setSummary(summaryData.summary ?? null);
      }

      if (sharesRes.ok) {
        const shareData = await sharesRes.json();
        setShares(shareData.shares ?? []);
      }
    } catch (error) {
      setFilesError(error instanceof Error ? error.message : "加载失败");
    } finally {
      setFilesLoading(false);
    }
  }

  useEffect(() => {
    void loadData(statusFilter, query);
  }, [statusFilter, query]);

  const filtered = useMemo(() => files, [files]);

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
      void loadData(statusFilter, query);
    }, 300);
  }

  async function updateStatus(fileId: string, status: "active" | "trashed") {
    await fetch(`/api/files/${fileId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await loadData(statusFilter, query);
  }

  async function loadPreview(fileId: string) {
    setPreviewLoading(true);
    setPreview(null);
    const res = await fetch(`/api/files/${fileId}/preview`);
    const data = await res.json();
    setPreview(data.preview ?? null);
    setPreviewLoading(false);
  }

  async function onSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await loadData(statusFilter, query);
  }

  async function createShare(fileId: string) {
    const password = window.prompt("设置分享密码（可留空）", "") ?? "";
    const expiresInput = window.prompt("有效期（小时，默认24）", "24") ?? "24";
    const expiresInHours = Number(expiresInput) || 24;

    const res = await fetch("/api/shares", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId, password, expiresInHours, allowDownload: true }),
    });
    const data = await res.json();

    if (res.ok && data?.share?.url) {
      setLastShareUrl(data.share.url as string);
      await navigator.clipboard.writeText(data.share.url as string).catch(() => undefined);
      await loadData(statusFilter, query);
    } else {
      alert(data?.error ?? "创建分享失败");
    }
  }

  async function revokeShare(token: string) {
    await fetch(`/api/shares/${token}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: false }),
    });
    await loadData(statusFilter, query);
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-slate-100 via-white to-slate-100 px-4 py-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-3xl border border-slate-200/80 bg-white/80 p-6 shadow-sm backdrop-blur">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.22em] text-slate-500">Next-Gen Drive · MVP 02</p>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900">个人云盘工作台</h1>
              <p className="mt-1 text-sm text-slate-600">上传、筛选、回收站、预览元数据全链路打通</p>
            </div>
            <Badge className="w-fit rounded-full bg-slate-900 px-3 py-1 text-white hover:bg-slate-900">持续迭代中</Badge>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-4">
          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardDescription>总文件数</CardDescription><CardTitle>{summary?.totalFiles ?? "--"}</CardTitle></CardHeader></Card>
          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardDescription>有效文件</CardDescription><CardTitle>{summary?.activeFiles ?? "--"}</CardTitle></CardHeader></Card>
          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardDescription>回收站</CardDescription><CardTitle>{summary?.trashFiles ?? "--"}</CardTitle></CardHeader></Card>
          <Card className="rounded-2xl"><CardHeader className="pb-2"><CardDescription>已用空间</CardDescription><CardTitle>{summary ? formatSize(summary.totalSizeBytes) : "--"}</CardTitle></CardHeader></Card>
        </section>

        <section className="grid gap-5 lg:grid-cols-5">
          <Card className="rounded-2xl lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><CloudUpload className="size-4" /> 上传中心</CardTitle>
              <CardDescription>分片会话演示（Route Handlers）</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input type="file" onChange={onUpload} />
              {uploading && <Progress value={progress} />}
              {uploadState ? (
                <div className="rounded-xl border bg-slate-50 p-3 text-xs text-slate-600">
                  <p>会话 {uploadState.id}</p>
                  <p className="mt-1">状态 {uploadState.status} · {uploadState.uploadedChunks}/{uploadState.totalChunks}</p>
                </div>
              ) : <p className="rounded-xl border border-dashed p-4 text-xs text-slate-500">未开始上传，选择一个文件触发分片流程。</p>}
            </CardContent>
          </Card>

          <Card className="rounded-2xl lg:col-span-3">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base"><HardDriveDownload className="size-4" /> 文件浏览</CardTitle>
                <div className="flex gap-2">
                  <Button size="sm" variant={statusFilter === "active" ? "default" : "outline"} onClick={() => setStatusFilter("active")}>有效文件</Button>
                  <Button size="sm" variant={statusFilter === "trashed" ? "default" : "outline"} onClick={() => setStatusFilter("trashed")}>回收站</Button>
                  <Button size="sm" variant={statusFilter === "all" ? "default" : "outline"} onClick={() => setStatusFilter("all")}>全部</Button>
                </div>
              </div>
              <form onSubmit={onSearchSubmit} className="relative w-full">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
                <Input className="pl-9" placeholder="搜索文件名" value={query} onChange={(e) => setQuery(e.target.value)} />
              </form>
            </CardHeader>
            <CardContent>
              {filesLoading ? (
                <div className="space-y-2">{Array.from({ length: 4 }).map((_, idx) => <div key={idx} className="h-16 animate-pulse rounded-xl bg-slate-100" />)}</div>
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
                    <div key={file.id} className="flex flex-col gap-2 rounded-xl border bg-white p-3">
                      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                        <div>
                          <p className="font-medium text-slate-900">{file.name}</p>
                          <p className="text-xs text-slate-500">{file.folder} · {file.updatedAt}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{file.type}</Badge>
                          <Badge variant={file.status === "active" ? "secondary" : "outline"}>{file.status}</Badge>
                          <span className="text-sm text-slate-600">{formatSize(file.size)}</span>
                          <Button size="sm" variant="outline" onClick={() => void loadPreview(file.id)}><Eye className="mr-1 size-4" />预览</Button>
                          <Button size="sm" variant="outline" onClick={() => void createShare(file.id)}><Link2 className="mr-1 size-4" />分享</Button>
                          {file.status === "active" ? (
                            <Button size="sm" variant="outline" onClick={() => void updateStatus(file.id, "trashed")}><Trash2 className="mr-1 size-4" />移入回收站</Button>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => void updateStatus(file.id, "active")}><RotateCcw className="mr-1 size-4" />恢复</Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        <section className="rounded-2xl border bg-white p-4 text-xs text-slate-500">
          <p className="flex items-center gap-2 font-medium text-slate-700"><Database className="size-4" /> 状态覆盖：loading / empty / error / success + trash/restore + preview metadata</p>
          {lastShareUrl ? (
            <p className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-700">最近分享链接（已尝试自动复制）：{lastShareUrl}</p>
          ) : null}
          {previewLoading ? (
            <p className="mt-2">正在加载预览信息...</p>
          ) : preview ? (
            <div className="mt-2 rounded-xl border bg-slate-50 p-3 text-slate-700">
              <p className="font-medium">预览：{preview.name}</p>
              <p className="mt-1">类型：{preview.previewType} / {preview.mimeType}</p>
              <p>大小：{formatSize(preview.sizeBytes)}</p>
              <p>来源：{preview.source}</p>
              <p className="text-xs text-slate-500">{preview.note}</p>
            </div>
          ) : (
            <p className="mt-2">点击文件「预览」查看预览元数据。</p>
          )}

          <div className="mt-4 space-y-2">
            <p className="font-medium text-slate-700">最近分享记录</p>
            {shares.length === 0 ? (
              <p>暂无分享记录</p>
            ) : (
              <div className="space-y-2">
                {shares.slice(0, 5).map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-slate-50 px-3 py-2">
                    <div>
                      <p className="text-slate-800">{item.file.name}</p>
                      <p className="text-xs text-slate-500">{item.url} · {item.isActive ? "生效中" : "已停用"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => window.open(item.url, "_blank")}>访问</Button>
                      {item.isActive ? <Button size="sm" variant="outline" onClick={() => void revokeShare(item.token)}>停用</Button> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
