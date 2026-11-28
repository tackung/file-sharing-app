import { useEffect, useState } from "react";
import type { FileData } from "./useHomePage";

const emptySelection: ReadonlySet<string> = new Set();

export default function useFileMoveSelection(scope: string, files: FileData[]) {
  const [selection, setSelection] = useState({ scope, names: emptySelection });
  const names = selection.scope === scope ? selection.names : emptySelection;

  useEffect(() => {
    setSelection({ scope, names: emptySelection });
  }, [scope]);

  return {
    names,
    selectAll: () => setSelection({ scope, names: new Set(files.map((file) => file.name)) }),
    clear: () => setSelection({ scope, names: emptySelection }),
    toggle: (name: string) => setSelection((previous) => {
      const next = new Set(previous.scope === scope ? previous.names : emptySelection);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return { scope, names: next };
    }),
  };
}
