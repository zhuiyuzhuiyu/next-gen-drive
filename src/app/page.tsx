"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Clock3,
  Database,
  Eye,
  FolderTree,
  HardDrive,
  Link2,
  Search,
  Shield,
  Trash2,
  RotateCcw,
} from "lucide-react";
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
};

type PreviewData = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  previewType: string;
  previewUrl: string | null;
  source: string;
  note: string;
};

type ShareItem = {
  id: string;
  token: string;
  url: string;
  isActive: boolean;
  allowDownload: boolean;
  accessCount: number;
  failedAttempts: number;
  lastAccessAt: string | null;
  expiresAt: string | null;
  file: { id: string; name: string };
};

type Pagination = { page: number; pageSize: number; total: number; totalPages: number };

function formatSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

export default function Home() {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [shares, setShares] = useState<ShareItem[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [currentPage, setCurrentPage] = useState(1);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "trashed" | "all">("active");
  const [sortBy, setSortBy] = useState<"updatedAt" | "size" | "name">("updatedAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [filesError, setFilesError] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadState, setUploadState] = useState<UploadState | null>(null);
  const [lastShareUrl, setLastShareUrl] = useState<string | null>(null);
  const [sharePwdDrafts, setSharePwdDrafts] = useState<Record<string, string>>({});
  const [editingShareToken, setEditingShareToken] = useState<string | null>(null);
  const [editAllowDownload, setEditAllowDownload] = useState(true);
  const [editExpireHours, setEditExpireHours] = useState("24");
  const [editPassword, setEditPassword] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function loadData(filter: "active" | "trashed" | "all", keyword: string, page = currentPage) {
    setFilesLoading(true);
    setFilesError(null);
    try {
      const search = new URLSearchParams({ status: filter });
      if (keyword.trim()) search.set("q", keyword.trim());
      search.set("page", String(page));
      search.set("pageSize", String(pagination.pageSize));

      const [filesRes, summaryRes, sharesRes] = await Promise.all([
        fetch(`/api/files?${search.toString()}`),
        fetch("/api/dashboard/summary"),
        fetch("/api/shares"),
      ]);

      if (!filesRes.ok) throw new Error("文件加载失败");

      const filesData = await filesRes.json();
      setFiles(filesData.files ?? []);
      if (filesData.pagination) {
        setPagination(filesData.pagination as Pagination);
      }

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

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    void loadData(statusFilter, query, currentPage);
  }, [statusFilter, query, currentPage]);

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);

    const initRes = await fetch("/api/uploads/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: file.name, fileSize: file.size }),
    });
    const init = await initRes.json();
    const session = init?.session as UploadState;
    if (!session?.id) return;

    setUploadState(session);
    for (let i = 0; i < session.totalChunks; i += 1) {
      const chunkRes = await fetch(`/api/uploads/${session.id}/chunk`, { method: "POST" });
      const chunk = await chunkRes.json();
      const latest = chunk?.session as UploadState;
      if (!latest) break;
      setUploadState(latest);
      setProgress(Math.round((latest.uploadedChunks / latest.totalChunks) * 100));
    }

    await fetch(`/api/uploads/${session.id}/complete`, { method: "POST" });
    setUploading(false);
    await loadData(statusFilter, query);
  }

  async function updateStatus(fileId: string, status: "active" | "trashed", refresh = true) {
    await fetch(`/api/files/${fileId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (refresh) {
      await loadData(statusFilter, query);
    }
  }

  async function loadPreview(fileId: string) {
    const res = await fetch(`/api/files/${fileId}/preview`);
    const data = await res.json();
    setPreview(data.preview ?? null);
  }

  async function createShare(fileId: string) {
    const password = sharePwdDrafts[fileId] ?? "";

    const res = await fetch("/api/shares", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId, password, expiresInHours: 24, allowDownload: true }),
    });
    const data = await res.json();

    if (res.ok && data?.share?.url) {
      setLastShareUrl(data.share.url as string);
      await navigator.clipboard.writeText(data.share.url as string).catch(() => undefined);
      setSharePwdDrafts((prev) => ({ ...prev, [fileId]: "" }));
      await loadData(statusFilter, query);
    }
  }

  async function updateShare(token: string, payload: Record<string, unknown>) {
    await fetch(`/api/shares/${token}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await loadData(statusFilter, query);
    setToast("分享配置已更新");
  }

  async function revokeShare(token: string) {
    await updateShare(token, { isActive: false });
  }

  function openShareEditor(token: string) {
    const target = shares.find((item) => item.token === token);
    if (!target) return;
    setEditingShareToken(token);
    setEditAllowDownload(target.allowDownload);
    setEditExpireHours("24");
    setEditPassword("");
  }

  async function saveShareEditor() {
    if (!editingShareToken) return;
    const hours = Number(editExpireHours);
    if (!Number.isFinite(hours) || hours < 0) {
      setToast("有效期必须是大于等于0的数字");
      return;
    }

    setSaveBusy(true);
    await updateShare(editingShareToken, {
      allowDownload: editAllowDownload,
      expiresInHours: hours,
      password: editPassword,
    });
    setSaveBusy(false);
    setEditingShareToken(null);
  }

  async function bulkMove(status: "active" | "trashed") {
    await Promise.all(selectedIds.map((id) => updateStatus(id, status, false)));
    setSelectedIds([]);
    await loadData(statusFilter, query);
  }

  async function disableRiskyShares() {
    const risky = shares.filter((item) => item.failedAttempts > 0 || (item.expiresAt && new Date(item.expiresAt).getTime() - Date.now() < 6 * 3600 * 1000));
    await Promise.all(risky.map((item) => updateShare(item.token, { isActive: false })));
    setToast(`已停用 ${risky.length} 条风险分享`);
  }

  const displayedFiles = [...files].sort((a, b) => {
    const direction = sortDir === "asc" ? 1 : -1;
    if (sortBy === "size") return (a.size - b.size) * direction;
    if (sortBy === "name") return a.name.localeCompare(b.name) * direction;
    return a.updatedAt.localeCompare(b.updatedAt) * direction;
  });

  return (
    <main className="min-h-screen bg-gradient-to-br from-sky-50 via-indigo-50 to-violet-100 text-slate-900">
      <header className="border-b border-indigo-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 p-2 text-white shadow-sm"><HardDrive className="size-4" /></div>
            <div>
              <p className="text-sm font-semibold">Next-Gen Drive</p>
              <p className="text-xs text-slate-500">Personal Cloud · Pro UI</p>
            </div>
          </div>
          <Badge className="bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white">MVP Alpha</Badge>
        </div>
      </header>

      <div className="pointer-events-none fixed inset-0 -z-10 opacity-40 [background:radial-gradient(circle_at_20%_20%,#a5b4fc_0,transparent_36%),radial-gradient(circle_at_80%_10%,#67e8f9_0,transparent_32%),radial-gradient(circle_at_80%_80%,#c4b5fd_0,transparent_30%)]" />
      {toast ? (
        <div className="mx-auto mt-3 max-w-7xl rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {toast}
          <button className="ml-3 text-emerald-900 underline" onClick={() => setToast(null)}>关闭</button>
        </div>
      ) : null}
      <div className="mx-auto grid max-w-7xl gap-4 px-4 py-4 lg:grid-cols-[220px_1fr]">
        <aside className="rounded-2xl border border-indigo-100 bg-white/90 p-3 shadow-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">文件分区</p>
          <div className="space-y-2">
            <Button className="w-full justify-start" variant={statusFilter === "active" ? "default" : "ghost"} onMouseDown={(e) => e.preventDefault()} onClick={() => { setStatusFilter("active"); setCurrentPage(1); }}><FolderTree className="mr-2 size-4" />我的文件</Button>
            <Button className="w-full justify-start" variant={statusFilter === "trashed" ? "default" : "ghost"} onMouseDown={(e) => e.preventDefault()} onClick={() => { setStatusFilter("trashed"); setCurrentPage(1); }}><Trash2 className="mr-2 size-4" />回收站</Button>
            <Button className="w-full justify-start" variant={statusFilter === "all" ? "default" : "ghost"} onMouseDown={(e) => e.preventDefault()} onClick={() => { setStatusFilter("all"); setCurrentPage(1); }}><Database className="mr-2 size-4" />全部文件</Button>
          </div>

          <div className="mt-6 space-y-3 text-xs text-slate-500">
            <p className="flex items-center gap-2"><Shield className="size-4" /> 分享支持密码/时效/停用</p>
            <p className="flex items-center gap-2"><Clock3 className="size-4" /> 错误密码超过 5 次自动锁定</p>
          </div>
        </aside>

        <section className="flex h-[calc(100vh-96px)] flex-col gap-4 overflow-hidden">
          <div className="grid gap-3 md:grid-cols-4">
            <Card><CardHeader className="pb-2"><CardDescription>总文件</CardDescription><CardTitle>{summary?.totalFiles ?? "--"}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>有效</CardDescription><CardTitle>{summary?.activeFiles ?? "--"}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>回收站</CardDescription><CardTitle>{summary?.trashFiles ?? "--"}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>已用空间</CardDescription><CardTitle>{summary ? formatSize(summary.totalSizeBytes) : "--"}</CardTitle></CardHeader></Card>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <Card className="bg-white/90">
              <CardHeader className="pb-2"><CardTitle className="text-base">上传会话状态</CardTitle><CardDescription>实时可用，不放无效按钮</CardDescription></CardHeader>
              <CardContent className="space-y-1 text-sm text-slate-600">
                {uploadState ? (
                  <>
                    <p>会话：{uploadState.id}</p>
                    <p>状态：{uploadState.status}</p>
                    <p>进度：{uploadState.uploadedChunks}/{uploadState.totalChunks}</p>
                  </>
                ) : (
                  <p>当前暂无上传任务。</p>
                )}
              </CardContent>
            </Card>
            <Card className="bg-white/90 lg:col-span-2">
              <CardHeader className="pb-2"><CardTitle className="text-base">分享风险监控</CardTitle><CardDescription>只显示有决策价值的数据</CardDescription></CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>活跃分享：{shares.filter((s) => s.isActive).length} 条</p>
                <p>24h内到期：{shares.filter((s) => s.expiresAt && new Date(s.expiresAt).getTime() - Date.now() < 24 * 3600 * 1000).length} 条</p>
                <p>存在失败尝试：{shares.filter((s) => s.failedAttempts > 0).length} 条</p>
              </CardContent>
            </Card>
          </div>

          <Card className="mt-auto flex flex-1 flex-col overflow-hidden">
            <CardHeader>
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <CardTitle>文件列表</CardTitle>
                <div className="flex w-full gap-2 md:w-auto">
                  <div className="relative w-full md:w-72">
                    <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" />
                    <Input className="pl-9" placeholder="搜索文件" value={query} onChange={(e) => setQuery(e.target.value)} />
                  </div>
                  <Input type="file" onChange={onUpload} className="max-w-[220px]" />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={selectedIds.length === 0} onClick={() => void bulkMove("trashed")}>批量移入回收站（{selectedIds.length}）</Button>
                <Button size="sm" variant="outline" disabled={selectedIds.length === 0} onClick={() => void bulkMove("active")}>批量恢复（{selectedIds.length}）</Button>
              </div>
              {uploading ? <Progress value={progress} /> : null}
              {uploadState ? <CardDescription>上传会话：{uploadState.id} · {uploadState.uploadedChunks}/{uploadState.totalChunks}</CardDescription> : null}
            </CardHeader>
            <CardContent className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {filesLoading ? <div className="h-[420px] animate-pulse rounded-xl bg-slate-100" /> : null}
              {filesError ? <p className="flex items-center gap-2 text-sm text-red-600"><AlertTriangle className="size-4" />{filesError}</p> : null}
              {!filesLoading && !filesError ? (
                <div className="min-h-0 flex-1 overflow-auto rounded-xl border">
                  <table className="w-full text-sm">
                    <thead className="bg-gradient-to-r from-indigo-50 to-sky-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left">
                          <input
                            type="checkbox"
                            checked={displayedFiles.length > 0 && selectedIds.length === displayedFiles.length}
                            onChange={(e) => setSelectedIds(e.target.checked ? displayedFiles.map((f) => f.id) : [])}
                          />
                        </th>
                        <th className="px-3 py-2 text-left">
                          <button className="font-medium" onClick={() => { setSortBy("name"); setSortDir(sortDir === "asc" ? "desc" : "asc"); }}>文件名</button>
                        </th>
                        <th className="px-3 py-2 text-left">类型</th>
                        <th className="px-3 py-2 text-left">
                          <button className="font-medium" onClick={() => { setSortBy("size"); setSortDir(sortDir === "asc" ? "desc" : "asc"); }}>大小</button>
                        </th>
                        <th className="px-3 py-2 text-left">
                          <button className="font-medium" onClick={() => { setSortBy("updatedAt"); setSortDir(sortDir === "asc" ? "desc" : "asc"); }}>更新时间</button>
                        </th>
                        <th className="px-3 py-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedFiles.map((file) => (
                        <tr key={file.id} className="border-t hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <input type="checkbox" checked={selectedIds.includes(file.id)} onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...prev, file.id] : prev.filter((id) => id !== file.id))} />
                          </td>
                          <td className="px-3 py-2 font-medium">{file.name}</td>
                          <td className="px-3 py-2">{file.type}</td>
                          <td className="px-3 py-2">{formatSize(file.size)}</td>
                          <td className="px-3 py-2">{file.updatedAt}</td>
                          <td className="px-3 py-2 text-right">
                            <div className="flex justify-end gap-2">
                              <Button size="sm" variant="outline" onClick={() => void loadPreview(file.id)}><Eye className="mr-1 size-4" />预览</Button>
                              <input
                                value={sharePwdDrafts[file.id] ?? ""}
                                onChange={(e) => setSharePwdDrafts((prev) => ({ ...prev, [file.id]: e.target.value }))}
                                placeholder="分享密码(可空)"
                                className="h-8 w-28 rounded-md border px-2 text-xs"
                              />
                              <Button size="sm" variant="outline" onClick={() => void createShare(file.id)}><Link2 className="mr-1 size-4" />分享</Button>
                              <a href={`/api/files/${file.id}/download`} className="inline-flex items-center rounded-md border px-3 py-1 text-xs">下载</a>
                              {file.status === "active" ? (
                                <Button size="sm" variant="outline" onClick={() => void updateStatus(file.id, "trashed")}><Trash2 className="mr-1 size-4" />回收站</Button>
                              ) : (
                                <Button size="sm" variant="outline" onClick={() => void updateStatus(file.id, "active")}><RotateCcw className="mr-1 size-4" />恢复</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                <p>第 {pagination.page}/{pagination.totalPages} 页 · 共 {pagination.total} 条</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>上一页</Button>
                  <Button size="sm" variant="outline" disabled={currentPage >= pagination.totalPages} onClick={() => setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))}>下一页</Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="hidden grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>预览面板</CardTitle>
                <CardDescription>真实文件流接入前的预览元数据层</CardDescription>
              </CardHeader>
              <CardContent>
                {preview ? (
                  <div className="space-y-2 text-sm">
                    <p className="font-medium">{preview.name}</p>
                    <p>{preview.mimeType} · {formatSize(preview.sizeBytes)}</p>
                    {preview.previewUrl && preview.previewType === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={preview.previewUrl} alt={preview.name} className="max-h-48 rounded-lg border object-contain" />
                    ) : null}
                    {preview.previewUrl && preview.previewType === "pdf" ? (
                      <iframe src={preview.previewUrl} className="h-56 w-full rounded-lg border" title={preview.name} />
                    ) : null}
                    {preview.previewUrl ? (
                      <a className="text-xs text-blue-600" href={preview.previewUrl} target="_blank">打开原始预览链接</a>
                    ) : null}
                    <p className="text-slate-500">{preview.note}</p>
                  </div>
                ) : <p className="text-sm text-slate-500">点击文件“预览”查看信息。</p>}
                {lastShareUrl ? <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">最近分享：{lastShareUrl}</p> : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle>分享管理</CardTitle>
                    <CardDescription>访问量/失败次数/停用管理</CardDescription>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => void disableRiskyShares()}>一键停用风险分享</Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {shares.slice(0, 5).map((item) => (
                  <div key={item.id} className="rounded-lg border bg-slate-50 p-2 text-xs">
                    <p className="font-medium text-slate-700">{item.file.name}</p>
                    <p className="text-slate-500">访问 {item.accessCount} 次 · 失败 {item.failedAttempts} 次</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <a className="truncate text-blue-600" href={item.url} target="_blank">{item.url}</a>
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" onClick={() => void openShareEditor(item.token)}>编辑</Button>
                        <Button size="sm" variant="outline" onClick={() => void updateShare(item.token, { allowDownload: !item.allowDownload })}>{item.allowDownload ? "禁下" : "可下"}</Button>
                        <Button size="sm" variant="outline" onClick={() => void updateShare(item.token, { expiresInHours: 24 })}>续24h</Button>
                        <Button size="sm" variant="outline" onClick={() => void updateShare(item.token, { expiresInHours: 0 })}>永久</Button>
                        <Button size="sm" variant="outline" onClick={() => void updateShare(item.token, { password: "" })}>清密码</Button>
                        {item.isActive ? <Button size="sm" variant="outline" onClick={() => void revokeShare(item.token)}>停用</Button> : <Badge variant="outline">已停用</Badge>}
                      </div>
                    </div>
                  </div>
                ))}
                {shares.length === 0 ? <p className="text-sm text-slate-500">暂无分享记录</p> : null}
              </CardContent>
            </Card>
          </div>

          {editingShareToken ? (
            <div className="fixed right-4 top-20 z-20 w-80 rounded-2xl border border-indigo-200 bg-white p-4 shadow-2xl">
              <p className="text-sm font-semibold">编辑分享配置</p>
              <p className="mt-1 text-xs text-slate-500">Token: {editingShareToken}</p>
              <div className="mt-3 space-y-3 text-sm">
                <label className="flex items-center justify-between">
                  <span>允许下载</span>
                  <input type="checkbox" checked={editAllowDownload} onChange={(e) => setEditAllowDownload(e.target.checked)} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-500">有效期（小时，0=永久）</span>
                  <Input value={editExpireHours} onChange={(e) => setEditExpireHours(e.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs text-slate-500">新密码（留空=清除）</span>
                  <Input value={editPassword} onChange={(e) => setEditPassword(e.target.value)} />
                </label>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => void saveShareEditor()} disabled={saveBusy}>{saveBusy ? "保存中..." : "保存"}</Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingShareToken(null)}>取消</Button>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
