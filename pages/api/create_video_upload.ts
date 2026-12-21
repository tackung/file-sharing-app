import type { NextApiRequest, NextApiResponse } from "next";
import { Storage } from "@google-cloud/storage";
import { getVideoContentType } from "@/libs/fileMeta";
import { requireAllowedUser } from "@/libs/server/auth";
import { getStorageRootPrefix } from "@/libs/server/storagePath";
import { normalizePath, validateFileName } from "./utils/path";

const storage = new Storage({ keyFilename: process.env.STORAGE_SA_KEY });

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "Method Not Allowed" });
  }
  if (!(await requireAllowedUser(req, res))) return;

  const { fileName, path, size, generation } = req.body ?? {};
  const origin = req.headers.origin;
  let objectName: string;
  let contentType: string | undefined;
  try {
    // GCS uses the initiating Origin for subsequent cross-origin chunk requests.
    const source = new URL(origin ?? "");
    if (source.origin !== origin || !["http:", "https:"].includes(source.protocol) ||
        source.host !== req.headers.host?.toLowerCase()) {
      throw new Error("Invalid origin");
    }
    if (typeof fileName !== "string" || typeof path !== "string" ||
        typeof generation !== "string" || !/^(0|[1-9]\d*)$/.test(generation) ||
        !Number.isSafeInteger(size) || size <= 0) {
      throw new Error("Invalid input");
    }
    const name = validateFileName(fileName);
    contentType = getVideoContentType(name);
    if (!contentType || name !== fileName) throw new Error("Invalid video name");
    objectName = normalizePath(path) + name;
  } catch {
    return res.status(400).json({ message: "動画の形式、サイズ、保存先を確認してください。" });
  }

  try {
    const bucket = process.env.BUCKET_NAME;
    if (!bucket) throw new Error("Missing bucket");
    const file = storage.bucket(bucket).file(getStorageRootPrefix() + objectName);
    const [sessionUri] = await file.createResumableUpload({
      origin,
      metadata: { contentType, contentLength: size },
      preconditionOpts: { ifGenerationMatch: generation },
    });
    return res.status(200).json({ sessionUri });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && Number(error.code) === 412) {
      return res.status(409).json({ message: "保存先が変更されました。一覧を再確認してください。" });
    }
    // SDK errors can include the session URI.
    return res.status(500).json({ message: "動画のアップロードを開始できませんでした。" });
  }
}
