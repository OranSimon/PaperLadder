import { z } from "zod";
import { MAX_PDF_PAGES } from "./types";

const pdfMimeTypeSchema = z.literal("application/pdf");

const extractedBlockSchema = z
  .object({
    kind: z.enum(["title", "text", "list", "formula", "caption", "reference"]),
    text: z.string(),
    confidence: z.number().finite().optional()
  })
  .strict();

const extractedPageSchema = z
  .object({
    pageNumber: z.number().int().positive(),
    blocks: z.array(extractedBlockSchema)
  })
  .strict();

const extractionWarningSchema = z
  .object({
    code: z.enum(["UNSUPPORTED_BLOCK_SKIPPED", "EMPTY_PAGE", "STRUCTURE_UNCERTAIN"]),
    message: z.string(),
    pageNumber: z.number().int().positive().optional()
  })
  .strict();

export const extractedDocumentSchema = z
  .object({
    fileName: z.string().min(1),
    mimeType: pdfMimeTypeSchema,
    pageCount: z.number().int().positive().max(MAX_PDF_PAGES),
    pages: z.array(extractedPageSchema),
    warnings: z.array(extractionWarningSchema),
    metadata: z
      .object({
        provider: z.string().min(1),
        model: z.string().min(1),
        durationMs: z.number().finite().nonnegative()
      })
      .strict()
  })
  .strict()
  .superRefine((document, context) => {
    if (document.pageCount !== document.pages.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "pageCount must equal the number of pages",
        path: ["pageCount"]
      });
    }

    const sortedPageNumbers = document.pages
      .map((page) => page.pageNumber)
      .sort((left, right) => left - right);
    for (const [index, pageNumber] of sortedPageNumbers.entries()) {
      if (pageNumber !== index + 1) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: "page numbers must contain every page from 1 through pageCount",
          path: ["pages", index, "pageNumber"]
        });
      }
    }

    const hasReadableContent = document.pages.some((page) =>
      page.blocks.some((block) => block.text.trim().length > 0)
    );
    if (!hasReadableContent) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "the document must contain readable content",
        path: ["pages"]
      });
    }
  });

export const documentExtractionSourceSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("bytes"),
      fileName: z.string().min(1),
      mimeType: pdfMimeTypeSchema,
      bytes: z.instanceof(Uint8Array)
    })
    .strict(),
  z
    .object({
      kind: z.literal("url"),
      fileName: z.string().min(1),
      mimeType: pdfMimeTypeSchema,
      url: z.string().url()
    })
    .strict()
]);
