import { z } from "zod";

const mistralOcrBlockSchema = z
  .object({
    type: z.string().min(1),
    content: z.string(),
    confidence: z.number().finite().optional()
  })
  .strip();

const mistralOcrPageSchema = z
  .object({
    index: z.number().int().nonnegative(),
    markdown: z.string().optional(),
    blocks: z.array(mistralOcrBlockSchema).nullable().optional()
  })
  .passthrough();

export const mistralFileUploadResponseSchema = z
  .object({
    id: z.string().min(1),
    object: z.literal("file"),
    bytes: z.number().int().nonnegative().nullable(),
    created_at: z.number().int().nonnegative(),
    expires_at: z.number().int().nonnegative().nullable().optional(),
    filename: z.string().min(1),
    purpose: z.enum(["fine-tune", "batch", "ocr"]),
    sample_type: z
      .enum(["pretrain", "instruct", "batch_request", "batch_result", "batch_error", "ocr_input"])
      .nullable(),
    source: z.enum(["upload", "repository", "mistral"]),
    deleted: z.boolean().optional(),
    num_lines: z.number().int().nonnegative().nullable(),
    mimetype: z.string().nullable(),
    signature: z.string().nullable(),
    visibility: z.enum(["workspace", "user"]).optional()
  })
  .strict();

export const mistralFileUrlResponseSchema = z
  .object({
    url: z.string().url()
  })
  .strict();

export const mistralOcrResponseSchema = z
  .object({
    model: z.string().min(1),
    pages: z.array(mistralOcrPageSchema).min(1),
    document_annotation: z.string().nullable().optional(),
    usage_info: z.unknown().optional()
  })
  .strict();

export type MistralOcrResponse = z.infer<typeof mistralOcrResponseSchema>;
