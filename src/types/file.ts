export type DriveFile = {
  id: string;
  name: string;
  type: "image" | "pdf" | "video" | "audio" | "document" | "other";
  size: number;
  updatedAt: string;
  folder: string;
};
