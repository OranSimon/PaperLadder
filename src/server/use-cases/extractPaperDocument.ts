import { DocumentExtractionError } from "@/modules/document-extraction/errors";
import { preflightPdf } from "@/modules/document-extraction/pdfPreflight";
import { extractedDocumentSchema } from "@/modules/document-extraction/schemas";
import type {
  DocumentExtractionProvider,
  ExtractedDocument
} from "@/modules/document-extraction/types";
import { createDocumentExtractionProvider } from "../documentExtractionComposition";

export interface ExtractPaperDocumentInput {
  fileName: string;
  mimeType: string;
  size: number;
  bytes: Uint8Array;
}

export interface ExtractPaperDocumentDependencies {
  provider: DocumentExtractionProvider;
}

export async function extractPaperDocument(
  input: ExtractPaperDocumentInput,
  dependencies?: ExtractPaperDocumentDependencies
): Promise<ExtractedDocument> {
  const { pageCount } = await preflightPdf(input);
  const provider = dependencies?.provider ?? createDocumentExtractionProvider().provider;
  const document = await provider.extract({
    kind: "bytes",
    fileName: input.fileName,
    mimeType: "application/pdf",
    bytes: input.bytes
  });
  const parsed = extractedDocumentSchema.safeParse(document);
  if (!parsed.success || parsed.data.pageCount !== pageCount) {
    throw new DocumentExtractionError(
      "SCHEMA_VALIDATION",
      "The document extraction provider returned an invalid document.",
      false
    );
  }
  return parsed.data;
}
