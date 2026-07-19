import { z } from "zod";

export const paperBlockKindSchema = z.enum([
  "title",
  "author",
  "abstract",
  "heading",
  "paragraph",
  "formula",
  "figure_caption",
  "table_caption",
  "reference"
]);

export const sourceAnchorSchema = z
  .object({
    paperId: z.string().min(1),
    sectionId: z.string().min(1),
    blockId: z.string().min(1),
    startOffset: z.number().int().nonnegative().optional(),
    endOffset: z.number().int().nonnegative().optional(),
    selectedText: z.string().min(1).optional(),
    originId: z.string().min(1).optional()
  })
  .superRefine((anchor, context) => {
    if ((anchor.startOffset === undefined) !== (anchor.endOffset === undefined)) {
      context.addIssue({ code: "custom", path: ["endOffset"], message: "Offsets must be paired" });
    }
    if (
      anchor.startOffset !== undefined &&
      anchor.endOffset !== undefined &&
      anchor.endOffset < anchor.startOffset
    ) {
      context.addIssue({
        code: "custom",
        path: ["endOffset"],
        message: "endOffset must not precede startOffset"
      });
    }
  });

export const paperBlockSchema = z.object({
  id: z.string().min(1),
  paperId: z.string().min(1),
  sectionId: z.string().min(1),
  order: z.number().int().nonnegative(),
  kind: paperBlockKindSchema,
  text: z.string().min(1),
  pageNumber: z.number().int().positive().optional()
});

export const paperSectionSchema = z.object({
  id: z.string().min(1),
  paperId: z.string().min(1),
  title: z.string().min(1),
  normalizedTitle: z.string().min(1).optional(),
  order: z.number().int().nonnegative(),
  level: z.number().int().positive(),
  blockIds: z.array(z.string().min(1)).min(1)
});

export const parseWarningSchema = z.object({
  code: z.enum(["FALLBACK_SECTION", "TITLE_UNCERTAIN", "STRUCTURE_UNCERTAIN"]),
  message: z.string().min(1)
});

export const paperStructureSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  abstract: z.string().min(1).optional(),
  sections: z.array(paperSectionSchema).min(1),
  blocks: z.array(paperBlockSchema).min(1),
  parseWarnings: z.array(parseWarningSchema),
  createdAt: z.string().datetime()
});

export const paperSchema = paperStructureSchema;
