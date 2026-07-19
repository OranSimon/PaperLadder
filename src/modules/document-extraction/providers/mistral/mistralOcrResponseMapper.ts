import { DocumentExtractionError } from "../../errors";
import type { ExtractedDocument } from "../../types";
import { mistralOcrResponseSchema } from "./mistralOcrSchemas";

export interface MistralOcrDocumentIdentity {
  fileName: string;
  mimeType: "application/pdf";
}

export type MistralMappedOcrDocument = Omit<ExtractedDocument, "metadata">;

const blockKinds = {
  title: "title",
  text: "text",
  aside_text: "text",
  code: "text",
  list: "list",
  table: "text",
  equation: "formula",
  caption: "caption",
  references: "reference"
} as const;

function malformedResponseError(): DocumentExtractionError {
  return new DocumentExtractionError(
    "MALFORMED_PROVIDER_RESPONSE",
    "Mistral OCR returned an invalid response.",
    false
  );
}

function emptyDocumentError(): DocumentExtractionError {
  return new DocumentExtractionError(
    "EMPTY_DOCUMENT",
    "Mistral OCR returned no readable document content.",
    true
  );
}

export function mapMistralOcrResponse(
  response: unknown,
  identity: MistralOcrDocumentIdentity
): MistralMappedOcrDocument {
  const parsedResponse = mistralOcrResponseSchema.safeParse(response);
  if (!parsedResponse.success) throw malformedResponseError();

  const warnings: MistralMappedOcrDocument["warnings"] = [];
  const pages = [...parsedResponse.data.pages]
    .sort((left, right) => left.index - right.index)
    .map((page) => {
      const pageNumber = page.index + 1;
      const blocks: MistralMappedOcrDocument["pages"][number]["blocks"] = [];

      if (page.blocks === null || page.blocks === undefined || page.blocks.length === 0) {
        blocks.push({ kind: "text", text: page.markdown ?? "" });
        warnings.push({
          code: "STRUCTURE_UNCERTAIN",
          message: "OCR returned page Markdown without structured blocks.",
          pageNumber
        });
      } else {
        for (const block of page.blocks) {
          const kind = blockKinds[block.type as keyof typeof blockKinds];
          if (kind === undefined) {
            if (block.content.trim().length > 0) {
              warnings.push({
                code: "UNSUPPORTED_BLOCK_SKIPPED",
                message: "A non-text OCR block was skipped.",
                pageNumber
              });
            }
            continue;
          }

          blocks.push({
            kind,
            text: block.content,
            ...(block.confidence === undefined ? {} : { confidence: block.confidence })
          });
        }
      }

      if (blocks.length === 0) {
        warnings.push({
          code: "EMPTY_PAGE",
          message: "OCR returned no readable content for this page.",
          pageNumber
        });
      }

      return { pageNumber, blocks };
    });

  if (!pages.some((page) => page.blocks.some((block) => block.text.trim().length > 0))) {
    throw emptyDocumentError();
  }

  return {
    fileName: identity.fileName,
    mimeType: identity.mimeType,
    pageCount: pages.length,
    pages,
    warnings
  };
}
