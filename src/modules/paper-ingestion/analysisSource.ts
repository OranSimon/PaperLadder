import { z } from "zod";
import { extractedDocumentSchema } from "@/modules/document-extraction/schemas";
import type { PaperStructure } from "@/modules/paper-structure/types";
import {
  ExtractedDocumentIngestionService,
  extractedDocumentOriginalText
} from "./extractedDocumentIngestionService";
import type { PaperIngestionService } from "./types";

export const paperAnalysisSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("raw_text"), text: z.string().trim().min(20) }).strict(),
  z.object({ kind: z.literal("extracted_document"), document: extractedDocumentSchema }).strict()
]);

export type PaperAnalysisSource = z.infer<typeof paperAnalysisSourceSchema>;

export interface IngestedAnalysisSource {
  paper: PaperStructure;
  originalText: string;
}

export async function ingestPaperAnalysisSource(
  source: PaperAnalysisSource,
  services: {
    rawText: PaperIngestionService;
    extractedDocument: ExtractedDocumentIngestionService;
  }
): Promise<IngestedAnalysisSource> {
  const parsed = paperAnalysisSourceSchema.parse(source);
  if (parsed.kind === "raw_text") {
    return { paper: await services.rawText.ingest(parsed), originalText: parsed.text };
  }

  return {
    paper: await services.extractedDocument.ingest(parsed.document),
    originalText: extractedDocumentOriginalText(parsed.document)
  };
}
