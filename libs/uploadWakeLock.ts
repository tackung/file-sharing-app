// 1回のアップロードで、分割送信や複数ファイルの間も同じロックを使う。
export function createUploadWakeLock(signal: AbortSignal) {
  let enabled = false;
  let lock: WakeLockSentinel | undefined;
  let revision = 0;

  async function sync() {
    const current = ++revision;
    try {
      if (!enabled || document.visibilityState !== "visible") {
        const previous = lock;
        lock = undefined;
        await previous?.release();
      } else if (!lock || lock.released) {
        const granted = await navigator.wakeLock.request("screen");
        // 取得待ちに非表示・中止・完了となった場合、古い要求のロックを残さない。
        if (current === revision) lock = granted;
        else await granted.release();
      }
    } catch {
      // 省電力設定などでロックを操作できなくても送信を続ける。
    }
  }

  const stop = () => setEnabled(false);
  function setEnabled(next: boolean) {
    if (next === enabled || !navigator.wakeLock || (next && signal.aborted)) return;
    enabled = next;
    if (enabled) {
      document.addEventListener("visibilitychange", sync);
      signal.addEventListener("abort", stop);
    } else {
      document.removeEventListener("visibilitychange", sync);
      signal.removeEventListener("abort", stop);
    }
    void sync();
  }

  return setEnabled;
}
