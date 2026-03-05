export type UploadStep = {
  at: string;
  state: "initialized" | "uploading" | "completed";
  message: string;
};

export type UploadSession = {
  id: string;
  fileName: string;
  fileSize: number;
  chunkSize: number;
  totalChunks: number;
  uploadedChunks: number;
  status: "initialized" | "uploading" | "completed";
  steps: UploadStep[];
};

type UploadStore = Map<string, UploadSession>;

declare global {
  var __uploadStore: UploadStore | undefined;
}

function getStore() {
  if (!globalThis.__uploadStore) {
    globalThis.__uploadStore = new Map<string, UploadSession>();
  }
  return globalThis.__uploadStore;
}

export function createSession(fileName: string, fileSize: number, chunkSize = 5 * 1024 * 1024) {
  const id = crypto.randomUUID();
  const normalizedChunkSize = Number.isFinite(chunkSize) && chunkSize > 0 ? chunkSize : 5 * 1024 * 1024;
  const totalChunks = Math.max(1, Math.ceil(fileSize / normalizedChunkSize));
  const session: UploadSession = {
    id,
    fileName,
    fileSize,
    chunkSize: normalizedChunkSize,
    totalChunks,
    uploadedChunks: 0,
    status: "initialized",
    steps: [
      {
        at: new Date().toISOString(),
        state: "initialized",
        message: `上传会话已创建，共 ${totalChunks} 片`,
      },
    ],
  };

  getStore().set(id, session);
  return session;
}

export function getSession(id: string) {
  return getStore().get(id);
}

export function appendChunk(id: string) {
  const session = getStore().get(id);
  if (!session) return null;

  if (session.uploadedChunks < session.totalChunks) {
    session.uploadedChunks += 1;
    session.status = session.uploadedChunks === session.totalChunks ? "completed" : "uploading";
    session.steps.push({
      at: new Date().toISOString(),
      state: session.status,
      message:
        session.status === "completed"
          ? `分片上传完成（${session.uploadedChunks}/${session.totalChunks}）`
          : `已上传分片 ${session.uploadedChunks}/${session.totalChunks}`,
    });
  }

  getStore().set(id, session);
  return session;
}

export function completeSession(id: string) {
  const session = getStore().get(id);
  if (!session) return null;

  session.uploadedChunks = session.totalChunks;
  session.status = "completed";
  session.steps.push({
    at: new Date().toISOString(),
    state: "completed",
    message: "服务端已确认合并完成",
  });

  getStore().set(id, session);
  return session;
}
