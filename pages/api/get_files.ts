import { NextApiRequest, NextApiResponse } from "next";
import { requireAllowedUser } from "@/libs/server/auth";
import { Storage, type GetFilesOptions, type GetFilesResponse } from "@google-cloud/storage";
import { normalizePath } from "./utils/path";
import { getStorageRootPrefix } from "@/libs/server/storagePath";
import { isVideo } from "@/libs/fileMeta";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.status(405).json({ message: "Method Not Allowed" });
    return;
  }

  if (!(await requireAllowedUser(req, res))) return;
  const bucketName = process.env.BUCKET_NAME;
  if (!bucketName) {
    console.error("Environment variable BUCKET_NAME is not defined.");
    res.status(500).send("Server misconfiguration");
    return;
  }

  try {
    const rawPath = Array.isArray(req.query.path)
      ? req.query.path[0]
      : (req.query.path as string | undefined);
    const path = normalizePath(rawPath);
    const storage = new Storage({ keyFilename: process.env.STORAGE_SA_KEY });
    const bucket = storage.bucket(bucketName);
    const prefix = `${getStorageRootPrefix()}${path}`;
    let query: GetFilesOptions | null = { prefix, delimiter: "/", autoPaginate: false };
    const folderSet = new Set<string>();
    const files = [];

    while (query) {
      const [page, nextQuery, apiResponse]: GetFilesResponse = await bucket.getFiles(query);
      const prefixes = (apiResponse as { prefixes?: string[] } | undefined)?.prefixes ?? [];
      prefixes.forEach((folder) => folderSet.add(folder.slice(prefix.length)));

      for (const file of page) {
        const name = file.name.slice(prefix.length);
        const slash = name.indexOf("/");
        if (slash >= 0) {
          folderSet.add(name.slice(0, slash + 1));
        } else if (name && name !== ".keep") {
          const { size, updated, generation } = file.metadata;
          files.push({
            name, size, updated,
            generation: isVideo(name) && generation != null ? String(generation) : undefined,
          });
        }
      }
      query = nextQuery ? { ...nextQuery, autoPaginate: false } : null;
    }
    const folders = Array.from(folderSet);

    res.status(200).json({ folders, files });
  } catch (error) {
    console.log("Error retrieving file list:", error);
    res.status(500).json({ message: "Error retrieving file list" });
  }
}
