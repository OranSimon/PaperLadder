import { z } from "zod";

export const sourceSpanSchema = z
  .object({
    sectionId: z.string().min(1),
    paragraphIndex: z.number().int().nonnegative(),
    startOffset: z.number().int().nonnegative(),
    endOffset: z.number().int().nonnegative()
  })
  .refine((span) => span.endOffset >= span.startOffset, {
    message: "endOffset must be greater than or equal to startOffset",
    path: ["endOffset"]
  });

export const paperSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(1),
  sourceSpan: sourceSpanSchema
});

export const paperStructureSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  abstract: z.string().optional(),
  sections: z.array(paperSectionSchema).min(1),
  createdAt: z.string().datetime()
});

export const paperSchema = paperStructureSchema;
