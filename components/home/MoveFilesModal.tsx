import { useEffect, useId, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowUp, faChevronRight, faFolder, faFolderOpen } from "@fortawesome/free-solid-svg-icons";
import { apiFetch } from "@/libs/api";
import tenant from "@/libs/tenant";
import type { FileMoveResult } from "@/types/fileMove";

interface Props {
  source: string;
  names: string[];
  onClose: () => void;
  onStart: () => void;
  onFinish: () => void;
}

type Listing = { path: string; folders: string[]; error: boolean };
const labels = {
  moved: "移動済み",
  skipped: "同名のためスキップ",
  failed: "失敗",
} as const;
const focusRing = "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600";
const secondaryButton = `min-h-11 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 ${focusRing}`;
const statusStyles = {
  moved: "bg-emerald-50 text-emerald-800",
  skipped: "bg-amber-50 text-amber-900",
  failed: "bg-red-50 text-red-800",
} as const;

export default function MoveFilesModal({ source, names, onClose, onStart, onFinish }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const folderHeading = useRef<HTMLHeadingElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const active = useRef(false);
  const started = useRef(false);
  const titleId = useId();
  const [path, setPath] = useState(source);
  const [listing, setListing] = useState<Listing | null>(null);
  const [retry, setRetry] = useState(0);
  const [processed, setProcessed] = useState(0);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<FileMoveResult[]>([]);
  const [finished, setFinished] = useState(false);
  const currentListing = listing?.path === path ? listing : null;
  const canMove = !running && !finished && path !== source && currentListing && !currentListing.error;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    active.current = true;
    const previousFocus = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal();
    heading.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      active.current = false;
      element.close();
      document.body.style.overflow = overflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await apiFetch(`/api/get_files?path=${encodeURIComponent(path)}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Could not load folders");
        const { folders } = (await response.json()) as { folders: string[] };
        if (!controller.signal.aborted) {
          setListing({ path, folders: [...folders].sort((a, b) => a.localeCompare(b)), error: false });
        }
      } catch {
        if (!controller.signal.aborted) setListing({ path, folders: [], error: true });
      }
    };
    void load();
    return () => controller.abort();
  }, [path, retry]);

  useEffect(() => {
    if (finished) cancelButton.current?.focus();
  }, [finished]);

  const navigate = (next: string) => {
    if (next === path) return;
    folderHeading.current?.focus({ preventScroll: true });
    setListing(null);
    setPath(next);
  };

  const move = async () => {
    if (!canMove || started.current) return;
    started.current = true;
    heading.current?.focus();
    setRunning(true);
    onStart();

    const completed: FileMoveResult[] = [];
    for (let index = 0; index < names.length; index++) {
      const name = names[index];
      if (!active.current) return;
      try {
        // Send one file at a time so completed files can be reported as they finish.
        const response = await apiFetch("/api/move_files", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source, destination: path, fileNames: [name] }),
        });
        if (response.status >= 500) throw new Error("Unable to confirm result");
        if (!response.ok) {
          const { message } = await response.json();
          completed.push({ name, status: "failed", message });
        } else {
          const { results } = (await response.json()) as { results: FileMoveResult[] };
          if (results.length !== 1 || results[0].name !== name || !(results[0].status in labels)) {
            throw new Error("Unexpected move result");
          }
          completed.push(results[0]);
        }
      } catch {
        completed.push({
          name, status: "failed",
          message: "処理結果を確認できませんでした。移動元と移動先の一覧を確認してください。",
        });
        for (const pending of names.slice(index + 1)) {
          completed.push({ name: pending, status: "failed", message: "結果を確認できなかったため未実行です。" });
        }
        break;
      }
      if (active.current) setProcessed(completed.length);
    }
    if (!active.current) return;
    setResults(completed);
    setRunning(false);
    setFinished(true);
    onFinish();
  };

  const close = () => {
    if (!started.current || finished) onClose();
  };
  const root = tenant.rootFolderLabel;
  const displayPath = (value: string) => [root, ...value.split("/").filter(Boolean)].join(" / ");
  const segments = path.split("/").filter(Boolean);
  const crumbs = [
    { label: root, path: "" },
    ...segments.map((label, index) => ({ label, path: segments.slice(0, index + 1).join("/") + "/" })),
  ];

  const parentPath = crumbs[crumbs.length - 2]?.path;
  const counts = { moved: 0, skipped: 0, failed: 0 };
  for (const result of results) counts[result.status]++;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom) close();
      }}
      className="m-auto w-[calc(100%_-_2rem)] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50"
    >
      <div className="flex max-h-[calc(100dvh_-_2rem)] flex-col">
        <header className="flex shrink-0 items-start gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <FontAwesomeIcon icon={faFolderOpen} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} ref={heading} tabIndex={-1} className="text-lg font-semibold">
              {finished ? "移動結果" : running ? "ファイルを移動中" : "移動先を選択"}
            </h2>
            <p className="text-sm text-slate-600">ファイル {names.length} 件</p>
          </div>
        </header>

        <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <dl className="space-y-1 rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <div className="flex gap-3">
              <dt className="shrink-0 text-slate-600">移動元</dt>
              <dd className="min-w-0 break-all font-medium">{displayPath(source)}</dd>
            </div>
            {(running || finished) && (
              <div className="flex gap-3">
                <dt className="shrink-0 text-slate-600">移動先</dt>
                <dd className="min-w-0 break-all font-medium">{displayPath(path)}</dd>
              </div>
            )}
          </dl>

          {!running && !finished && (
            <>
              <details className="text-sm">
                <summary className={`w-fit cursor-pointer rounded py-2 text-slate-700 hover:text-blue-700 ${focusRing}`}>
                  対象ファイルを確認
                </summary>
                <ul className="mt-1 max-h-28 list-inside list-disc overflow-auto break-all rounded-lg bg-slate-50 p-3">
                  {names.map((name) => <li key={name}>{name}</li>)}
                </ul>
              </details>

              <div>
                <h3 ref={folderHeading} tabIndex={-1} className="mb-2 text-sm font-semibold">
                  選択中のフォルダ
                </h3>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1">
                    {parentPath !== undefined && (
                      <button type="button" onClick={() => navigate(parentPath)}
                        title="親フォルダへ戻る" aria-label="親フォルダへ戻る"
                        className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-700 hover:bg-slate-200 ${focusRing}`}>
                        <FontAwesomeIcon icon={faArrowUp} className="h-4 w-4" />
                      </button>
                    )}
                    <nav aria-label="移動先の階層" className="min-w-0 py-1">
                      <ol className="flex flex-wrap items-center text-sm">
                        {crumbs.map(({ label, path: crumbPath }) => (
                          <li key={crumbPath} className="flex max-w-full items-center">
                            {crumbPath !== "" && (
                              <FontAwesomeIcon icon={faChevronRight} className="mx-1 h-2 w-2 shrink-0 text-slate-500" />
                            )}
                            {crumbPath === path ? (
                              <span aria-current="location" className="break-all px-2 py-2 font-semibold">{label}</span>
                            ) : (
                              <button type="button" onClick={() => navigate(crumbPath)}
                                className={`min-h-11 cursor-pointer break-all rounded px-2 text-left text-blue-700 hover:bg-blue-100 ${focusRing}`}>
                                {label}
                              </button>
                            )}
                          </li>
                        ))}
                      </ol>
                    </nav>
                  </div>
                  {!currentListing ? (
                    <p role="status" className="px-3 py-4 text-sm text-slate-600">フォルダを読み込み中…</p>
                  ) : currentListing.error ? (
                    <div className="space-y-2 px-3 py-4">
                      <p role="alert" className="text-sm text-red-800">フォルダを取得できませんでした。</p>
                      <button type="button" className={secondaryButton} onClick={() => {
                        folderHeading.current?.focus({ preventScroll: true });
                        setListing(null);
                        setRetry((value) => value + 1);
                      }}>再試行</button>
                    </div>
                  ) : currentListing.folders.length === 0 ? (
                    <p className="px-3 py-4 text-sm text-slate-600">この中にフォルダはありません。</p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {currentListing.folders.map((folder) => (
                        <li key={folder}>
                          <button type="button" className={`flex min-h-12 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-sm hover:bg-blue-50 ${focusRing}`}
                            onClick={() => navigate(path + folder)}>
                            <FontAwesomeIcon icon={faFolder} className="h-4 w-4 shrink-0 text-blue-700" />
                            <span className="min-w-0 flex-1 break-all font-medium">{folder.replace(/\/$/, "")}</span>
                            <FontAwesomeIcon icon={faChevronRight} className="h-3 w-3 shrink-0 text-slate-500" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </>
          )}

          {running && (
            <div className="space-y-2">
              <p role="status" className="text-sm text-slate-700">{processed} / {names.length} 件を処理</p>
              <progress value={processed} max={names.length} aria-label="移動の進捗" className="block h-2 w-full accent-blue-700" />
            </div>
          )}

          {finished && (
            <>
              <ul aria-label="移動結果の内訳" className="flex flex-wrap gap-2">
                {Object.entries(counts).map(([status, count]) => {
                  const key = status as keyof typeof labels;
                  return count > 0 && (
                    <li key={key} className={`rounded-md px-2.5 py-1.5 text-sm font-semibold ${statusStyles[key]}`}>
                      {labels[key]} {count} 件
                    </li>
                  );
                })}
              </ul>
              <ul aria-label="ファイルごとの結果" className="divide-y divide-slate-200 rounded-xl border border-slate-200 text-sm">
                {results.map(({ name, status, message }) => (
                  <li key={name} className="space-y-1 px-3 py-2">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="min-w-0 break-all font-medium">{name}</span>
                      <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${statusStyles[status]}`}>
                        {labels[status]}
                      </span>
                    </div>
                    {message && <p className="break-words text-slate-600">{message}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {!running && (
          <footer className="shrink-0 space-y-3 border-t border-slate-200 px-4 py-3 sm:px-6">
            {!finished && (
              path === source ? (
                <p className="text-sm text-slate-600">移動元と異なるフォルダを開いてください。</p>
              ) : (
                <div className="flex gap-3 text-sm">
                  <span className="shrink-0 text-slate-600">移動先</span>
                  <span className="min-w-0 truncate font-semibold" title={displayPath(path)}>{displayPath(path)}</span>
                </div>
              )
            )}
            <div className="flex justify-end gap-2">
              <button ref={cancelButton} type="button" className={secondaryButton} onClick={close}>
                {finished ? "閉じる" : "キャンセル"}
              </button>
              {!finished && (
                <button type="button" disabled={!canMove} onClick={move}
                  className={`min-h-11 cursor-pointer rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-default disabled:bg-slate-200 disabled:text-slate-600 ${focusRing}`}>
                  ここに移動
                </button>
              )}
            </div>
          </footer>
        )}
      </div>
    </dialog>
  );
}
