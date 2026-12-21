import { useEffect, useRef, useState } from "react";
import { faDownload } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import type { FileData } from "@/hooks/useHomePage";
import { getVideoUrl } from "@/libs/videoUrl";

export default function VideoDownloadButton({ file, path }: { file: FileData; path: string }) {
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => request.current?.abort(), []);

  const download = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    try {
      const url = await getVideoUrl(file, path, "attachment", controller.signal);
      if (controller.signal.aborted) return;
      // GCS supplies Content-Disposition so the browser streams directly to disk.
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.rel = "noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "ダウンロードを開始できませんでした。");
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={download} disabled={busy} aria-label={`Download ${file.name}`}
        className="inline-flex items-center gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm font-semibold text-blue-700 shadow-sm hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60">
        <FontAwesomeIcon icon={faDownload} className="h-3" />
        {busy ? "準備中..." : error ? "Download 再試行" : "Download"}
      </button>
      {error && <span role="alert" className="basis-full text-sm text-red-700">{error}</span>}
    </>
  );
}
