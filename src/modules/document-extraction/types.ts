export const MAX_PDF_BYTES = 50 * 1024 * 1024;
export const MAX_PDF_PAGES = 100;

export type ExtractedBlockKind = "title" | "text" | "list" | "formula" | "caption" | "reference";

export interface ExtractionWarning {
  code: "UNSUPPORTED_BLOCK_SKIPPED" | "EMPTY_PAGE" | "STRUCTURE_UNCERTAIN";
  message: string;
  pageNumber?: number;
}

export interface ExtractedDocument {
  fileName: string;
  mimeType: "application/pdf";
  pageCount: number;
  pages: Array<{
    pageNumber: number;
    blocks: Array<{
      kind: ExtractedBlockKind;
      text: string;
      confidence?: number;
    }>;
  }>;
  warnings: ExtractionWarning[];
  metadata: {
    provider: string;
    model: string;
    durationMs: number;
  };
}

export type DocumentExtractionSource =
  | {
      kind: "bytes";
      fileName: string;
      mimeType: "application/pdf";
      bytes: Uint8Array;
    }
  | {
      kind: "url";
      fileName: string;
      mimeType: "application/pdf";
      url: string;
    };

export interface DocumentExtractionProvider {
  extract(source: DocumentExtractionSource): Promise<ExtractedDocument>;
}
