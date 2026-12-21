import type { UploadStatus } from "@/hooks/useFileUpload";
import { isVideo } from "@/libs/fileMeta";

interface Props {
  status: UploadStatus;
  onResume: () => void;
  onCancel: () => void;
}

const labels = {
  sending: "アップロード中",
  checking: "接続を確認中",
  offline: "オフラインです。接続が戻ると再開します",
  paused: "通信が途切れました。接続を確認して再開してください",
};

export default function UploadProgress({ status, onResume, onCancel }: Props) {
  const { phase, currentFileName, currentIndex, total, percent } = status;
  return (
    <div className="space-y-3 rounded-xl border border-blue-100 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-800">
        <span className="min-w-0 break-all">{currentFileName}</span>
        <span className="shrink-0 tabular-nums">{percent.toFixed(1)}%</span>
      </div>
      <div role="progressbar" aria-label={currentFileName} aria-valuenow={Math.floor(percent)}
        className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full bg-blue-600 motion-safe:transition-all" style={{ width: `${percent}%` }} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span role="status" className={phase === "paused" ? "text-amber-800" : "text-slate-600"}>
          {labels[phase]}（{currentIndex + 1}/{total}件）
        </span>
        {isVideo(currentFileName) && (
          <div className="flex gap-2">
            {phase === "paused" && (
              <button type="button" onClick={onResume}
                className="min-h-11 rounded-lg bg-blue-700 px-4 font-semibold text-white hover:bg-blue-800">
                再開
              </button>
            )}
            <button type="button" onClick={onCancel}
              className="min-h-11 rounded-lg border border-slate-200 px-4 font-semibold text-slate-700 hover:bg-slate-50">
              中止
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
