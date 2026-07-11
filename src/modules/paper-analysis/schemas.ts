import { z } from "zod";
import type { ArgumentNode } from "./types";

export const annotationTypeSchema = z.enum(["concept", "claim", "evidence"]);
export const argumentNodeTypeSchema = z.enum([
  "research_problem",
  "premise",
  "claim",
  "evidence",
  "inference",
  "conclusion",
  "limitation"
]);
export const conceptCategorySchema = z.enum([
  "core",
  "methods",
  "mathematical",
  "experiments_metrics"
]);
export const conceptImportanceSchema = z.enum(["high", "medium", "supporting"]);

export const sourceAnchorSchema = z
  .object({
    paperId: z.string().min(1),
    sectionId: z.string().min(1),
    blockId: z.string().min(1),
    startOffset: z.number().int().nonnegative().optional(),
    endOffset: z.number().int().nonnegative().optional(),
    quote: z.string(),
    originId: z.string().min(1).optional()
  })
  .refine(
    (anchor) =>
      anchor.startOffset === undefined ||
      anchor.endOffset === undefined ||
      anchor.endOffset >= anchor.startOffset,
    { message: "endOffset must be greater than or equal to startOffset", path: ["endOffset"] }
  );

export const paperBlockSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("paragraph"),
  text: z.string()
});

export const analyzedPaperSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  blocks: z.array(paperBlockSchema),
  conceptCount: z.number().int().nonnegative(),
  claimCount: z.number().int().nonnegative()
});

export const analysisItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  summary: z.string().min(1),
  source: sourceAnchorSchema
});

export const argumentNodeSchema: z.ZodType<ArgumentNode> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    type: argumentNodeTypeSchema,
    title: z.string().min(1),
    summary: z.string().min(1),
    source: sourceAnchorSchema,
    relation: z.string().min(1).optional(),
    children: z.array(argumentNodeSchema)
  })
);

export const paperConceptMentionSchema = z.object({
  id: z.string().min(1),
  conceptId: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().min(1),
  category: conceptCategorySchema,
  importance: conceptImportanceSchema,
  source: sourceAnchorSchema
});

export const paperAnnotationSchema = z.object({
  id: z.string().min(1),
  type: annotationTypeSchema,
  label: z.string().min(1),
  source: sourceAnchorSchema,
  target: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("concept"), itemId: z.string().min(1) }),
    z.object({ kind: z.literal("argument"), itemId: z.string().min(1) })
  ])
});

export const paperAnalysisSchema = z.object({
  id: z.string().min(1),
  paperId: z.string().min(1),
  document: z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    authors: z.array(z.string().min(1)),
    year: z.number().int(),
    venue: z.string(),
    sections: z.array(analyzedPaperSectionSchema)
  }),
  overview: z.object({
    researchQuestion: analysisItemSchema,
    contributions: z.array(analysisItemSchema),
    method: analysisItemSchema,
    findings: z.array(analysisItemSchema),
    limitations: z.array(analysisItemSchema)
  }),
  arguments: z.array(argumentNodeSchema),
  concepts: z.array(paperConceptMentionSchema),
  annotations: z.array(paperAnnotationSchema)
});
