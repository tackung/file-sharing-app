import type { NextApiRequest, NextApiResponse } from "next";
import { Storage, type Bucket, type File } from "@google-cloud/storage";
import { requireAllowedUser } from "@/libs/server/auth";
import { getStorageRootPrefix } from "@/libs/server/storagePath";
import type { FileMoveResult } from "@/types/fileMove";
import { normalizePath, validateFileName } from "./utils/path";

function hasCode(error: unknown, code: number) {
  return typeof error === "object" && error !== null &&
    "code" in error && Number(error.code) === code;
}

async function copyFile(source: File, destination: File, generation: string) {
  // Send both preconditions on every rewrite call, including large files.
  let rewriteToken: string | undefined;
  do {
    const [body] =
      await source.request({
        method: "POST",
        uri: `/rewriteTo/b/${destination.bucket.name}/o/${encodeURIComponent(destination.name)}`,
        qs: {
          ifSourceGenerationMatch: generation,
          ifGenerationMatch: 0,
          ...(rewriteToken ? { rewriteToken } : {}),
        },
        json: {},
      });
    const response = body as { done?: boolean; rewriteToken?: string };
    if (response.done === true) return;
    rewriteToken = response.rewriteToken;
  } while (rewriteToken);
  throw new Error("Incomplete rewrite response");
}

async function preserveFolder(bucket: Bucket, prefix: string) {
  const marker = bucket.file(`${prefix}.keep`);
  const [exists] = await marker.exists();
  if (exists) return;
  try {
    await marker.save("", {
      resumable: false,
      contentType: "application/octet-stream",
      preconditionOpts: { ifGenerationMatch: 0 },
    });
  } catch (error) {
    if (!hasCode(error, 412)) throw error;
  }
}

async function moveFile(
  bucket: Bucket, sourcePrefix: string, destinationPrefix: string, name: string,
  preserveSource: boolean
): Promise<FileMoveResult> {
  const source = bucket.file(sourcePrefix + name);
  const destination = bucket.file(destinationPrefix + name);
  let copied = false;
  let attemptedCopy = false;

  try {
    const [metadata] = await source.getMetadata();
    const generation = String(metadata.generation);
    if (!/^[1-9][0-9]*$/.test(generation)) throw new Error("Missing object generation");
    attemptedCopy = true;
    await copyFile(source, destination, generation);
    copied = true;

    if (preserveSource) await preserveFolder(bucket, sourcePrefix);
    await bucket.request({
      method: "DELETE",
      uri: `/o/${encodeURIComponent(source.name)}`,
      qs: { ifGenerationMatch: generation },
    });
    return { name, status: "moved" };
  } catch (error) {
    if (copied) {
      console.error("Could not finish file move:", error);
      return {
        name, status: "failed",
        message: "コピー後に移動を完了できませんでした。両方のフォルダを確認してください。",
      };
    }
    if (hasCode(error, 412)) {
      try {
        const [exists] = await destination.exists();
        if (exists) return { name, status: "skipped" };
      } catch (lookupError) {
        console.error("Could not check move destination:", lookupError);
      }
      return { name, status: "failed", message: "ファイルが変更されたか、同名ファイルと競合しました。" };
    }
    if (hasCode(error, 404)) {
      return { name, status: "failed", message: "移動元のファイルが見つかりません。" };
    }
    console.error("Could not move file:", error);
    return {
      name, status: "failed",
      message: attemptedCopy
        ? "コピー結果を確認できませんでした。両方のフォルダを確認してください。"
        : "移動元のファイル情報を取得できませんでした。",
    };
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "Method Not Allowed" });
  }
  if (!(await requireAllowedUser(req, res))) return;

  let sourcePath: string;
  let destinationPath: string;
  let names: string[];
  try {
    const { source, destination, fileNames } = req.body ?? {};
    if (typeof source !== "string" || typeof destination !== "string" ||
        !Array.isArray(fileNames) || fileNames.length === 0) {
      throw new Error("Invalid move request");
    }
    sourcePath = normalizePath(source);
    destinationPath = normalizePath(destination);
    if (sourcePath === destinationPath) throw new Error("Same folder");

    names = fileNames.map((name: unknown) => {
      if (typeof name !== "string" || name === ".keep") throw new Error("Invalid file name");
      validateFileName(name);
      return name;
    });
    if (new Set(names).size !== names.length) throw new Error("Duplicate names");
  } catch {
    return res.status(400).json({ message: "移動元・移動先・ファイル名を確認してください。" });
  }

  try {
    const bucketName = process.env.BUCKET_NAME;
    if (!bucketName) throw new Error("BUCKET_NAME is required");
    const storage = new Storage({ keyFilename: process.env.STORAGE_SA_KEY, retryOptions: { autoRetry: false } });
    const bucket = storage.bucket(bucketName);
    const root = getStorageRootPrefix();
    const destinationPrefix = root + destinationPath;
    if (destinationPath) {
      const [files] = await bucket.getFiles({
        prefix: destinationPrefix,
        maxResults: 1,
        autoPaginate: false,
      });
      if (files.length === 0) {
        return res.status(404).json({ message: "移動先フォルダが見つかりません。" });
      }
    }

    const results: FileMoveResult[] = [];
    for (const name of names) {
      results.push(await moveFile(bucket, root + sourcePath, destinationPrefix, name, sourcePath !== ""));
    }
    return res.status(200).json({ results });
  } catch (error) {
    console.error("Could not prepare file move:", error);
    return res.status(500).json({ message: "移動先を確認できませんでした。" });
  }
}
