import usePreviewDialog from "@/hooks/usePreviewDialog";
import { useId } from "react";
import type { FileData } from "@/hooks/useHomePage";
import useVideoPreview from "@/hooks/useVideoPreview";
import VideoDownloadButton from "./VideoDownloadButton";

interface Props {
  file: FileData;
  path: string;
  onClose: () => void;
}

export default function VideoPreviewModal({ file, path, onClose }: Props) {
  const titleId = useId();
  const { dialog, closeButton, onBackdropClick } = usePreviewDialog(onClose);
  const { videoRef, attempt, loading, notice, error, retry } = useVideoPreview(file, path);

  return (
    <dialog ref={dialog} aria-labelledby={titleId} aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        if (document.fullscreenElement) void document.exitFullscreen();
        else onClose();
      }}
      onClick={onBackdropClick}
      className="m-auto max-h-[94dvh] w-[calc(100%_-_1.5rem)] max-w-5xl overflow-auto rounded-2xl bg-white p-4 text-slate-800 shadow-xl backdrop:bg-slate-900/75 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={titleId} title={file.name} className="min-w-0 truncate text-base font-semibold sm:text-lg">{file.name}</h2>
        <button ref={closeButton} type="button" onClick={onClose}
          className="min-h-11 shrink-0 rounded-lg bg-slate-100 px-3 text-sm font-semibold hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-blue-500">
          ✗ Close
        </button>
      </div>
      <div className="relative flex min-h-36 items-center justify-center overflow-hidden rounded-lg bg-black">
        <video key={attempt} ref={videoRef} controls playsInline preload="metadata" aria-label={file.name}
          className={`max-h-[max(9rem,calc(90dvh_-_11rem))] w-full object-contain ${error || loading ? "hidden" : ""}`} />
        {loading && <p role="status" className="p-6 text-sm text-white">動画を読み込み中...</p>}
        {error && (
          <div className="max-w-lg space-y-4 px-5 py-8 text-center text-sm text-white">
            <p role="alert">{error}</p>
            <button type="button" onClick={retry}
              className="min-h-11 rounded-lg bg-white px-5 font-semibold text-blue-700 hover:bg-blue-50">
              再試行
            </button>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
        {notice && <p role="status" className="mr-auto text-sm text-slate-600">{notice}</p>}
        <VideoDownloadButton file={file} path={path} />
      </div>
    </dialog>
  );
}
