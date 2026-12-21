import { apiFetch } from "@/libs/api";
import { getVideoContentType } from "@/libs/fileMeta";

export type UploadPhase = "sending" | "checking" | "offline" | "paused";

interface UploadOptions {
  file: File;
  path: string;
  generation: string;
  signal: AbortSignal;
  progress: (percent: number) => void;
  setPhase: (phase: UploadPhase) => void;
  waitForResume: () => Promise<void>;
}

export class UploadError extends Error {
  constructor(message: string, readonly uncertain = false) {
    super(message);
    Object.setPrototypeOf(this, UploadError.prototype);
  }
}

const CHUNK_SIZE = 8 * 1024 * 1024;
const MAX_RETRIES = 3;

function put(url: string, body: Blob | null, options: UploadOptions, offset = 0, range?: string) {
  const { signal, file, progress } = options;
  return new Promise<{ status: number; range: string | null }>((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    if (body) xhr.setRequestHeader("Content-Type", getVideoContentType(file.name) ?? file.type);
    if (range) xhr.setRequestHeader("Content-Range", range);
    xhr.timeout = body ? 600_000 : 30_000;
    const abort = () => xhr.abort();
    signal.addEventListener("abort", abort, { once: true });
    xhr.upload.onprogress = (event) => {
      if (!signal.aborted && body && file.size) {
        progress(Math.min(99.9, (offset + event.loaded) / file.size * 100));
      }
    };
    xhr.onloadend = () => {
      signal.removeEventListener("abort", abort);
      if (signal.aborted) reject(signal.reason);
      else resolve({ status: xhr.status, range: xhr.status === 308 ? xhr.getResponseHeader("Range") : null });
    };
    xhr.send(body);
  });
}

function waitForConnection(signal: AbortSignal, delay: number) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const done = () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", done);
      signal.removeEventListener("abort", done);
      if (signal.aborted) reject(signal.reason);
      else resolve();
    };
    const online = navigator.onLine;
    const timer = online ? window.setTimeout(done, delay) : undefined;
    if (!online) window.addEventListener("online", done);
    signal.addEventListener("abort", done, { once: true });
  });
}

function retryable(status: number) {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

async function startSession({ file, path, generation, signal }: UploadOptions) {
  const response = await apiFetch("/api/create_video_upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: file.name, path, size: file.size, generation }),
    signal,
  });
  if (retryable(response.status)) return null;
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new UploadError("ログインし直してからお試しください。");
    }
    throw new UploadError(response.status === 409
      ? "保存先が変更されました。一覧を再確認してください。"
      : "動画の形式、サイズ、保存先を確認してください。");
  }
  const { sessionUri } = await response.json();
  if (typeof sessionUri !== "string" || !sessionUri) {
    throw new UploadError("動画の送信先を取得できませんでした。");
  }
  return sessionUri;
}

async function uploadVideo(options: UploadOptions) {
  const { file, signal, setPhase, progress } = options;
  let session: string | null = null;
  let offset = 0;
  let lastEnd = 0;
  let retries = 0;
  let checking = false;
  let uncertain = false;

  // Only a confirmed advance resets the retry budget, even if a probe succeeds.
  async function recover() {
    checking = !!session;
    if (retries === MAX_RETRIES) {
      setPhase("paused");
      await options.waitForResume();
      retries = 0;
    } else {
      setPhase(navigator.onLine ? "checking" : "offline");
      await waitForConnection(signal, 1000 * 2 ** retries);
      retries++;
    }
  }

  try {
    while (true) {
      signal.throwIfAborted();
      if (!navigator.onLine) {
        setPhase("offline");
        await waitForConnection(signal, 0);
        continue;
      }
      if (!session) {
        try {
          session = await startSession(options);
        } catch (error) {
          if (error instanceof UploadError || signal.aborted) throw error;
        }
        if (!session) {
          await recover();
          continue;
        }
      }

      setPhase(checking ? "checking" : "sending");
      if (!checking) {
        lastEnd = Math.min(offset + CHUNK_SIZE, file.size);
        uncertain = lastEnd === file.size;
      }
      const result = await put(session, checking ? null : file.slice(offset, lastEnd), options, offset,
        checking ? `bytes */${file.size}` : `bytes ${offset}-${lastEnd - 1}/${file.size}`);
      if (result.status === 200 || result.status === 201) {
        progress(100);
        return;
      }
      if (retryable(result.status)) {
        await recover();
        continue;
      }
      if (result.status === 409 || result.status === 412) {
        throw new UploadError("保存先が変更されました。一覧を再確認してください。");
      }
      if (result.status === 404 || result.status === 410) {
        throw new UploadError("送信の有効期限が切れたか、送信先が見つかりません。一覧を確認してください。", uncertain);
      }
      if (result.status !== 308) {
        throw new UploadError("送信を続けられません。保存先を確認してから再度お試しください。", uncertain);
      }

      // A 308 with no Range can mean no bytes persisted. Never rewind a known offset.
      uncertain = false;
      const match = result.range?.match(/^bytes=0-(\d+)$/i);
      const next = match ? Number(match[1]) + 1 : 0;
      if (next < offset || next > lastEnd || next >= file.size || (result.range && !match)) {
        throw new UploadError("保存位置を確認できませんでした。一覧を再確認してください。");
      }
      if (next === offset && !checking) {
        await recover();
        continue;
      }
      if (next > offset) retries = 0;
      offset = next;
      progress(offset / file.size * 100);
      checking = false;
    }
  } catch (error) {
    if (session) {
      // The session URI cancels only the unfinished upload, never the original object.
      void fetch(session, { method: "DELETE", keepalive: true }).catch(() => {});
    }
    if (error instanceof UploadError) throw error;
    throw new UploadError(signal.aborted ? "送信を中止しました。" : "動画の送信に失敗しました。", uncertain);
  }
}

export async function uploadFile(options: UploadOptions) {
  const { file, path, signal } = options;
  if (getVideoContentType(file.name)) return uploadVideo(options);

  const response = await apiFetch("/api/generate_upload_url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileName: file.name, contentType: file.type, path }),
    signal,
  });
  if (!response.ok) throw new UploadError("アップロードURLの取得に失敗しました。");
  const { url } = await response.json();
  const { status } = await put(url, file, options);
  if (status !== 200) throw new UploadError("アップロードに失敗しました。", retryable(status));
}
