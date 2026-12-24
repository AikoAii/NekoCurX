import type {
  BuiltThemeSummary,
  LoadedCursorItem,
  ThemeBuildOptions,
} from "./types";

export interface RawCursorEntry {
  name: string;
  relativePath: string;
  bytes: Uint8Array;
}

export interface PipelineProgress {
  phase: "read" | "decode" | "encode" | "zip";
  current: number;
  total: number;
  label: string;
}

export type WorkerRequest =
  | {
      id: number;
      type: "decodeBatch";
      entries: RawCursorEntry[];
      infEntries: Array<[string, string]> | null;
    }
  | {
      id: number;
      type: "buildArchive";
      items: LoadedCursorItem[];
      options: ThemeBuildOptions;
    }
  | {
      id: number;
      type: "cancel";
      targetId: number;
    };

export type WorkerResponse =
  | {
      id: number;
      type: "progress";
      progress: PipelineProgress;
    }
  | {
      id: number;
      type: "decodeResult";
      items: LoadedCursorItem[];
    }
  | {
      id: number;
      type: "buildResult";
      summary: BuiltThemeSummary;
    }
  | {
      id: number;
      type: "error";
      message: string;
      code?: string;
    };
