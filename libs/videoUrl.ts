import { apiFetch } from "@/libs/api";
import type { FileData } from "@/hooks/useHomePage";

export async function getVideoUrl(
  file: FileData, path: string, disposition: "inline" | "attachment", signal: AbortSignal
): Promise<string> {
  const unavailable = "動画を取得できませんでした。一覧を再読み込みしてください。";
  if (!file.generation) throw new Error(unavailable);
  const failed = disposition === "inline" ? "動画を読み込めませんでした。" : "ダウンロードを開始できませんでした。";
  let response: Response;
  try {
    response = await apiFetch("/api/generate_download_url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, fileName: file.name, generation: file.generation, disposition }),
      signal,
    });
  } catch {
    throw new Error(failed);
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error("動画を取得できません。ログインし直してください。");
  }
  if (response.status === 409 || response.status === 404) throw new Error(unavailable);
  if (!response.ok) throw new Error(failed);
  const data = await response.json().catch(() => null);
  if (!data || typeof data.url !== "string" || !data.url) throw new Error(failed);
  return data.url;
}
