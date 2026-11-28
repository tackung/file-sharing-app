export type FileMoveResult = {
  name: string;
  status: "moved" | "skipped" | "failed";
  message?: string;
};
