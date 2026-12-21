import { useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faFolderOpen } from "@fortawesome/free-solid-svg-icons";
import Header from "@/components/Header";
import ConfirmDialog from "@/components/ConfirmDialog";
import Breadcrumbs from "@/components/home/Breadcrumbs";
import UploadActions from "@/components/home/UploadActions";
import UploadProgress from "@/components/home/UploadProgress";
import FolderGrid from "@/components/home/FolderGrid";
import ImageFileBrowser from "@/components/home/ImageFileBrowser";
import MoveFilesModal from "@/components/home/MoveFilesModal";
import useFileMoveSelection from "@/hooks/useFileMoveSelection";
import FolderModal from "@/components/home/FolderModal";
import { logout } from "@/libs/auth";
import useHomePage from "@/hooks/useHomePage";
import { TailSpin } from "react-loader-spinner";

const Home: React.FC = () => {
  const {
    user,
    breadcrumbs,
    selectedFiles,
    folders,
    confirmDialog,
    resumeUpload,
    cancelUpload,
    uploadStatus,
    uploading,
    downloading,
    pendingMutations,
    currentPath,
    newFolderName,
    folderNameError,
    loadingList,
    listRevision,
    canSelectFiles,
    isFolderModalOpen,
    currentPlayingFile,
    loadingAudioFile,
    sortKey,
    sortDirection,
    filterText,
    displayFiles,
    folderNameInputRef,
    handleFileChange,
    handleRemoveSelectedFile,
    handleUpload,
    handlePlayAudio,
    stopAudio,
    handleDownload,
    handleDeleteClick,
    handleDeleteFolderClick,
    handleFolderClick,
    closeConfirm,
    openFolderModal,
    closeFolderModal,
    setCurrentPath,
    fetchFileList,
    handleFolderNameChange,
    handleCreateFolder,
    handleSortKeyChange,
    handleToggleSortDirection,
    handleFilterTextChange,
    getFileIcon,
    isAudio,
    formatFileSize,
    convertToJST,
  } = useHomePage();

  const userId = user?.id;
  const selection = useFileMoveSelection(
    JSON.stringify([userId, currentPath, listRevision, filterText]),
    displayFiles
  );
  const [move, setMove] = useState<{ source: string; names: string[] } | null>(null);
  const moveDisabled = !canSelectFiles || selection.names.size === 0 ||
    uploading || pendingMutations > 0 || !!move;

  useEffect(() => {
    setMove(null);
  }, [userId, currentPath]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 text-slate-800">
      <Header user={user} logout={logout} />
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <Breadcrumbs breadcrumbs={breadcrumbs} onNavigate={setCurrentPath} />

        <UploadActions
          currentPath={uploadStatus?.path ?? currentPath}
          canUpload={canSelectFiles}
          selectedFiles={selectedFiles}
          uploading={uploading}
          onUpload={handleUpload}
          onFileChange={handleFileChange}
          onOpenFolderModal={openFolderModal}
          onReload={() => fetchFileList()}
          onRemoveSelectedFile={handleRemoveSelectedFile}
        />

        {uploadStatus && (
          <UploadProgress status={uploadStatus} onResume={resumeUpload} onCancel={cancelUpload} />
        )}

        <div className="space-y-6">
          <section className="bg-white/80 backdrop-blur border border-white/60 rounded-xl shadow-sm p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
              <div>
                <p className="text-xs text-slate-500">フォルダ</p>
                <h5 className="text-xl font-semibold text-slate-800">
                  フォルダ一覧
                </h5>
              </div>
              <span className="text-xs text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                {folders.length}件
              </span>
            </div>
            <FolderGrid
              folders={folders}
              loading={loadingList}
              onFolderClick={handleFolderClick}
              onDeleteFolderClick={handleDeleteFolderClick}
            />
          </section>

          <section className="bg-white/80 backdrop-blur border border-white/60 rounded-xl shadow-sm p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
              <div>
                <p className="text-xs text-slate-500">ファイル</p>
                <h5 className="text-xl font-semibold text-slate-800">
                  ファイル一覧
                </h5>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sortKey}
                  onChange={(e) =>
                    handleSortKeyChange(e.target.value as "name" | "updated")
                  }
                  className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-2 py-1 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                >
                  <option value="name">ファイル名</option>
                  <option value="updated">アップロード日時</option>
                </select>
                <button
                  onClick={handleToggleSortDirection}
                  className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-2 py-1 shadow-sm hover:border-blue-200 transition-colors"
                  aria-label="ソート順を切り替え"
                >
                  {sortDirection === "asc" ? "昇順" : "降順"}
                </button>
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => handleFilterTextChange(e.target.value)}
                  placeholder="名前/拡張子で絞り込む"
                  className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-1 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                />
                <span className="text-xs text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                  {displayFiles.length}件
                </span>
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500 mt-1">
                ※ステレオ(2ch)wavファイルはブラウザ再生できません
              </p>
            </div>
            {user && (
              <div
                role="group"
                aria-label="ファイル選択と移動"
                className={`my-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm sm:px-4 ${
                  selection.names.size > 0
                    ? "sticky top-2 z-10 border-blue-200 bg-blue-50"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <span aria-live="polite" className="font-medium text-slate-700">
                  {selection.names.size > 0
                    ? `${selection.names.size}件を選択中`
                    : "移動するファイルを選択"}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={selection.selectAll}
                    disabled={!canSelectFiles || displayFiles.length === 0 || selection.names.size === displayFiles.length}
                    title="表示中のファイルをすべて選択"
                    className="min-h-11 cursor-pointer rounded-lg px-2 text-slate-700 hover:bg-white focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-default disabled:text-slate-500">
                    全選択
                  </button>
                  {selection.names.size > 0 && (
                    <button type="button" onClick={selection.clear}
                      className="min-h-11 cursor-pointer rounded-lg px-2 text-slate-700 hover:bg-white focus-visible:ring-2 focus-visible:ring-blue-600">
                      選択を解除
                    </button>
                  )}
                  <button type="button" aria-disabled={moveDisabled}
                    onClick={() => {
                      if (!moveDisabled) setMove({ source: currentPath, names: Array.from(selection.names) });
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-blue-700 px-3 font-semibold text-white hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 aria-disabled:cursor-default aria-disabled:bg-slate-200 aria-disabled:text-slate-600">
                    <FontAwesomeIcon icon={faFolderOpen} className="h-4 w-4" />
                    移動先を選ぶ
                  </button>
                </div>
              </div>
            )}
            <ImageFileBrowser
              key={JSON.stringify([user?.id ?? null, currentPath, listRevision, loadingList])}
              currentPath={currentPath}
              files={user ? displayFiles : []}
              loading={loadingList}
              currentPlayingFile={currentPlayingFile}
              loadingAudioFile={loadingAudioFile}
              downloading={downloading}
              isAudio={isAudio}
              getFileIcon={getFileIcon}
              formatFileSize={formatFileSize}
              convertToJST={convertToJST}
              onPlayAudio={handlePlayAudio}
              stopAudio={stopAudio}
              onDownload={handleDownload}
              onDelete={handleDeleteClick}
              moveSelection={canSelectFiles ? selection : undefined}
            />
          </section>
        </div>

        {confirmDialog && (
          <ConfirmDialog
            message={confirmDialog.message}
            onConfirm={confirmDialog.onConfirm}
            onCancel={confirmDialog.onCancel ?? closeConfirm}
            confirmLabel={confirmDialog.confirmLabel}
            cancelLabel={confirmDialog.cancelLabel}
            variant={confirmDialog.variant}
          />
        )}

        {move && user && move.source === currentPath && (
          <MoveFilesModal
            key={user.id}
            source={move.source}
            names={move.names}
            onClose={() => setMove(null)}
            onStart={() => {
              if ((currentPlayingFile && move.names.includes(currentPlayingFile)) ||
                  (loadingAudioFile && move.names.includes(loadingAudioFile))) stopAudio();
            }}
            onFinish={() => {
              selection.clear();
              void fetchFileList();
            }}
          />
        )}

        <FolderModal
          isOpen={isFolderModalOpen}
          currentPath={currentPath}
          newFolderName={newFolderName}
          folderNameError={folderNameError}
          folderNameInputRef={folderNameInputRef}
          onChangeName={handleFolderNameChange}
          onClose={closeFolderModal}
          onCreate={() => handleCreateFolder(false)}
        />
      </div>
      {downloading && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 flex items-center justify-center z-50">
          <div className="flex items-center justify-center">
            <TailSpin color="#3b82f6" height={70} width={70} />
            <span className="ml-4 text-white text-lg">ダウンロード中...</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default Home;
