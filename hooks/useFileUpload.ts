import { useEffect, useRef, useState } from "react";
import { isVideo } from "@/libs/fileMeta";
import { UploadError, uploadFile, type UploadPhase } from "@/libs/upload";
import { createUploadWakeLock } from "@/libs/uploadWakeLock";
import type { DialogConfig, FileData } from "./useHomePage";

export interface UploadStatus {
  path: string;
  currentFileName: string;
  currentIndex: number;
  total: number;
  phase: UploadPhase;
  percent: number;
}

interface Props {
  userId?: string;
  currentPath: string;
  files: FileData[];
  canUpload: boolean;
  confirm: (dialog: DialogConfig | null) => void;
  refresh: () => Promise<void>;
}

export default function useFileUpload({ userId, currentPath, files, canUpload, confirm, refresh }: Props) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadStatus, setStatus] = useState<UploadStatus | null>(null);
  const active = useRef<AbortController | null>(null);
  const resume = useRef<(() => void) | null>(null);
  const refreshVisibleFolder = useRef(refresh);

  useEffect(() => { refreshVisibleFolder.current = refresh; }, [refresh]);

  useEffect(() => {
    const dispose = () => {
      active.current?.abort();
      active.current = null;
      resume.current = null;
    };
    const reset = () => {
      dispose();
      setStatus(null);
      setSelectedFiles([]);
      confirm(null);
    };
    reset();
    window.addEventListener("pagehide", reset);
    return () => {
      window.removeEventListener("pagehide", reset);
      dispose();
    };
  }, [userId, confirm]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (active.current) return;
    const accepted: File[] = [];
    const errors: string[] = [];
    const names = new Set(selectedFiles.map((file) => file.name));
    for (const file of Array.from(event.target.files ?? [])) {
      if (isVideo(file.name) && !file.size) {
        errors.push(`${file.name} は空の動画です。`);
      } else if (file.type.startsWith("video/") && !isVideo(file.name)) {
        errors.push(`${file.name} は対象外です。動画はMP4・MOVを選択してください。`);
      } else if (!names.has(file.name)) {
        accepted.push(file);
        names.add(file.name);
      }
    }
    setSelectedFiles([...selectedFiles, ...accepted]);
    event.target.value = "";
    if (errors.length) alert(errors.join("\n"));
  };

  const performUpload = async (targets: File[]) => {
    confirm(null);
    if (active.current || !canUpload || !userId) return;
    if (!targets.length) {
      alert("すべて同名ファイルのためアップロードを中止しました");
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    const setScreenAwake = createUploadWakeLock(signal);
    active.current = controller;
    setSelectedFiles(targets);
    const update = (patch: Partial<UploadStatus>) => {
      if (active.current === controller) setStatus((prev) => prev && { ...prev, ...patch });
    };
    const waitForResume = () => new Promise<void>((resolve, reject) => {
      signal.throwIfAborted();
      const abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, { once: true });
      resume.current = () => {
        resume.current = null;
        signal.removeEventListener("abort", abort);
        resolve();
      };
    });

    let index = 0;
    let message = "ファイルがアップロードされました！";
    try {
      for (; index < targets.length; index++) {
        signal.throwIfAborted();
        const file = targets[index];
        setScreenAwake(true);
        setStatus({
          path: currentPath, currentFileName: file.name, currentIndex: index,
          total: targets.length, phase: "sending", percent: 0,
        });
        const existing = files.find((stored) => stored.name === file.name);
        if (isVideo(file.name) && existing && !existing.generation) {
          throw new UploadError("動画の更新状況を確認できません。一覧を再読み込みしてください。");
        }
        await uploadFile({
          file, path: currentPath, generation: existing?.generation ?? "0", signal,
          progress: (percent) => update({ percent }),
          setPhase: (phase) => {
            setScreenAwake(phase === "sending" || phase === "checking");
            update({ phase });
          },
          waitForResume,
        });
        if (active.current !== controller) return;
        setSelectedFiles(targets.slice(index + 1));
      }
    } catch (error) {
      if (active.current !== controller) return;
      const unknown = error instanceof UploadError && error.uncertain;
      const reason = error instanceof UploadError ? error.message
        : signal.aborted ? "送信を中止しました。" : "アップロードに失敗しました。";
      setSelectedFiles(targets.slice(unknown ? index + 1 : index));
      message = [
        reason,
        `${unknown ? "結果不明" : "未完了"}　${targets[index].name}`,
        `完了済み ${index}件　未送信 ${targets.length - index - 1}件`,
        unknown ? "保存先の一覧で結果を確認してください。結果不明のファイルは選択から外しました。" : "",
      ].filter(Boolean).join("\n");
    } finally {
      setScreenAwake(false);
      if (active.current === controller) {
        active.current = null;
        resume.current = null;
        setStatus(null);
        void refreshVisibleFolder.current();
      }
    }
    alert(message);
  };

  const handleUpload = () => {
    if (active.current || !canUpload || !selectedFiles.length) return;
    const names = new Set(files.map((file) => file.name));
    const duplicates = selectedFiles.filter((file) => names.has(file.name));
    if (!duplicates.length) return void performUpload(selectedFiles);
    const list = duplicates.map((file) => `・${file.name}`).join("\n");
    confirm({
      message: `同じフォルダに以下のファイルが存在します。\n${list}\n\n上書きしてアップロードしますか？`,
      confirmLabel: "上書きしてアップロード",
      cancelLabel: "重複をスキップ",
      variant: "primary",
      onConfirm: () => void performUpload(selectedFiles),
      onCancel: () => void performUpload(selectedFiles.filter((file) => !names.has(file.name))),
    });
  };

  return {
    selectedFiles, uploadStatus, uploading: !!uploadStatus,
    handleUpload, handleFileChange,
    handleRemoveSelectedFile: (name: string) => {
      if (!active.current) setSelectedFiles((prev) => prev.filter((file) => file.name !== name));
    },
    resumeUpload: () => resume.current?.(),
    cancelUpload: () => active.current?.abort(),
  };
}
