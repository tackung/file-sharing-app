import React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFile, faPlus, faUpload } from "@fortawesome/free-solid-svg-icons";
import SelectedFiles from "@/components/home/SelectedFiles";
import { getFolderDisplayPath } from "@/libs/tenant";

interface Props {
  currentPath: string;
  selectedFiles: File[];
  uploading: boolean;
  canUpload: boolean;
  onUpload: () => void;
  onFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenFolderModal: () => void;
  onReload: () => void;
  onRemoveSelectedFile: (fileName: string) => void;
}

const UploadActions: React.FC<Props> = ({
  currentPath,
  selectedFiles,
  uploading,
  canUpload,
  onUpload,
  onFileChange,
  onOpenFolderModal,
  onReload,
  onRemoveSelectedFile,
}) => {
  const ready = canUpload && selectedFiles.length > 0 && !uploading;

  return (
    <div className="bg-white/80 backdrop-blur rounded-xl shadow-sm border border-white/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">アップロード先</p>
          <p className="break-all text-base font-semibold text-slate-800">
            {getFolderDisplayPath(currentPath)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="file-upload"
            className={`inline-flex items-center gap-2 rounded-full text-white px-4 py-2 text-sm shadow-sm focus-within:ring-2 focus-within:ring-blue-400 ${
              uploading ? "bg-slate-400 cursor-not-allowed" : "cursor-pointer bg-blue-600 hover:bg-blue-700"
            }`}
          >
            <FontAwesomeIcon icon={faFile} className="h-4" />
            <span>ファイルを選択</span>
            <input
              id="file-upload"
              name="file-upload"
              type="file"
              className="sr-only"
              onChange={onFileChange}
              multiple
              disabled={uploading}
              accept=".wav,.mp3,.zip,.png,.pdf,.jpg,.jpeg,.mp4,.mov"
            />
          </label>
          <button
            onClick={onUpload}
            disabled={!ready}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-sm transition-colors ${
              ready
                ? "bg-blue-500 text-white hover:bg-blue-600"
                : "bg-slate-200 text-slate-400 cursor-not-allowed"
            }`}
          >
            <FontAwesomeIcon icon={faUpload} className="h-4" />
            {uploading ? "アップロード中..." : "アップロード"}
          </button>
          <button
            onClick={onOpenFolderModal}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-sm transition-colors bg-white text-blue-700 border border-blue-100 hover:border-blue-300"
          >
            <FontAwesomeIcon icon={faPlus} className="h-4" />
            フォルダ作成
          </button>
          <button
            onClick={onReload}
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold shadow-sm transition-colors bg-white text-slate-600 border border-slate-100 hover:border-slate-300"
          >
            ↺ 再読み込み
          </button>
        </div>
      </div>
      <SelectedFiles
        selectedFiles={selectedFiles}
        onRemove={uploading ? undefined : onRemoveSelectedFile}
      />
    </div>
  );
};

export default UploadActions;
