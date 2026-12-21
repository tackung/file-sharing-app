import { NextApiRequest, NextApiResponse } from "next";
import { requireAllowedUser } from "@/libs/server/auth";
import { Storage } from "@google-cloud/storage";
import { normalizePath, validateFileName } from "./utils/path";
import { getStorageRootPrefix } from "@/libs/server/storagePath";
import { getImageContentType, getVideoContentType } from "@/libs/fileMeta";

function attachment(name: string) {
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) =>
    "%" + c.charCodeAt(0).toString(16).toUpperCase()
  );
  const fallback = name.replace(/[^\x20-\x7E]|["\\%]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.status(405).json({ message: "Method Not Allowed" });
    return;
  }

  if (!(await requireAllowedUser(req, res))) return;
  const { fileName, path: rawPath, generation, disposition } = req.body ?? {};

  let path: string;
  let safeFileName: string;
  try {
    if (typeof fileName !== "string" || (rawPath != null && typeof rawPath !== "string")) {
      throw new Error("Invalid input");
    }
    path = normalizePath(rawPath);
    safeFileName = validateFileName(fileName);
  } catch {
    return res.status(400).json({ message: "ファイル名とフォルダを確認してください。" });
  }

  try {
    const videoType = getVideoContentType(safeFileName);
    if (videoType && (typeof generation !== "string" || !/^[1-9]\d*$/.test(generation) ||
        (disposition !== "inline" && disposition !== "attachment"))) {
      return res.status(400).json({ message: "動画の指定が正しくありません。" });
    }
    const storage = new Storage({ keyFilename: process.env.STORAGE_SA_KEY });
    const bucketName = process.env.BUCKET_NAME;

    if (!bucketName) {
      console.error("Environment variable BUCKET_NAME is not defined");
      res.status(500).send("Server misconfigration");
      return;
    }

    const bucket = storage.bucket(bucketName);
    const file = bucket.file(`${getStorageRootPrefix()}${path}${safeFileName}`);

    if (videoType) {
      const [metadata] = await file.getMetadata();
      if (String(metadata.generation) !== generation) {
        return res.status(409).json({ message: "動画が更新されました。一覧を再読み込みしてください。" });
      }
    }

    const [url] = await file.getSignedUrl({
      version: "v4",
      action: "read",
      queryParams: videoType ? { generation } : undefined,
      responseDisposition: videoType
        ? disposition === "attachment" ? attachment(safeFileName) : "inline"
        : undefined,
      responseType: safeFileName.toLowerCase().endsWith(".wav")
        ? "audio/wav"
        : safeFileName.toLowerCase().endsWith(".mp3")
          ? "audio/mpeg"
          : videoType ?? getImageContentType(safeFileName),
      expires: Date.now() + 30 * 60 * 1000, // 30分後に失効
    });

    res.status(200).json({ url });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && Number(error.code) === 404) {
      return res.status(404).json({ message: "ファイルが見つかりません。" });
    }
    console.error("Error generating signed URL");
    res.status(500).json({ message: "Error generating signed URL" });
  }
}
