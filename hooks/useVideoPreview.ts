import { useEffect, useRef, useState } from "react";
import type { FileData } from "./useHomePage";
import { getVideoUrl } from "@/libs/videoUrl";

const RENEW_AFTER = 29 * 60 * 1000;
const unsupported = "このブラウザで動画を再生できません。原本をダウンロードして端末のプレーヤーでお試しください。";

export default function useVideoPreview(file: FileData, path: string) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const position = useRef(0);
  const renewed = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const controller = new AbortController();
    const { signal } = controller;
    const requestedAt = Date.now();
    setLoading(true);
    setError("");
    setNotice("");

    const rememberPosition = () => {
      if (!video.error && Number.isFinite(video.currentTime)) position.current = video.currentTime;
    };
    video.ontimeupdate = video.onseeking = rememberPosition;
    video.onloadedmetadata = () => {
      setLoading(false);
      if (position.current > 0 && position.current < video.duration) {
        video.currentTime = position.current;
        setNotice("再生ボタンを押すと続きから視聴できます。");
      }
    };
    video.onplaying = () => setNotice("");
    video.onerror = () => {
      if (signal.aborted) return;
      if (!renewed.current && Date.now() - requestedAt >= RENEW_AFTER) {
        renewed.current = true;
        setAttempt((value) => value + 1);
        return;
      }
      setLoading(false);
      setNotice("");
      setError(video.error?.code === MediaError.MEDIA_ERR_NETWORK
        ? "動画を読み込めませんでした。通信状況を確認してください。" : unsupported);
    };

    // A preview may be closed or unmounted before the request even starts.
    queueMicrotask(async () => {
      if (signal.aborted) return;
      try {
        const url = await getVideoUrl(file, path, "inline", signal);
        if (!signal.aborted) video.src = url;
      } catch (err) {
        if (!signal.aborted) setError(err instanceof Error ? err.message : "動画を読み込めませんでした。");
      } finally {
        // Mobile browsers may defer even metadata until the user presses Play.
        if (!signal.aborted) setLoading(false);
      }
    });

    return () => {
      controller.abort();
      video.onerror = video.onloadedmetadata = video.onplaying = null;
      video.ontimeupdate = video.onseeking = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [file, path, attempt]);

  const retry = () => {
    renewed.current = false;
    setAttempt((value) => value + 1);
  };
  return { videoRef, attempt, loading, error, notice, retry };
}
