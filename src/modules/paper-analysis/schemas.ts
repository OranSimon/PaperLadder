import { z } from "zod";
import { paperStructureSchema, sourceAnchorSchema } from "@/modules/paper-structure/schemas";

export { sourceAnchorSchema } from "@/modules/paper-structure/schemas";

export const analysisBasisSchema = z.enum(["explicit_statement", "model_inference"]);
export const analysisStageSchema = z.enum(["structure", "overview", "concepts", "arguments"]);
export const retryableAnalysisStageSchema = z.enum(["overview", "concepts", "arguments"]);
export const annotationTypeSchema = z.enum(["concept", "claim", "evidence"]);
export const argumentNodeKindSchema = z.enum([
  "research_problem",
  "premise",
  "claim",
  "evidence",
  "inference",
  "conclusion",
  "limitation"
]);
export const argumentRelationTypeSchema = z.enum([
  "SUPPORTS",
  "JUSTIFIES",
  "DERIVES_FROM",
  "EVALUATES",
  "QUALIFIES",
  "CONTRADICTS"
]);
export const conceptCategorySchema = z.enum([
  "core_concept",
  "method",
  "mathematical_concept",
  "metric",
  "dataset",
  "experimental_concept",
  "other"
]);
export const conceptImportanceSchema = z.enum(["high", "medium", "low"]);

export const analysisProvenanceSchema = z.object({
  sourceAnchors: z.array(sourceAnchorSchema).min(1),
  basis: analysisBasisSchema,
  confidence: z.number().min(0).max(1)
});

export const groundedAnalysisTextSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  provenance: analysisProvenanceSchema
});

export const paperOverviewSchema = z.object({
  objective: groundedAnalysisTextSchema,
  researchQuestion: groundedAnalysisTextSchema,
  coreContributions: z.array(groundedAnalysisTextSchema),
  methodSummary: z.array(groundedAnalysisTextSchema),
  mainFindings: z.array(groundedAnalysisTextSchema),
  limitations: z.array(groundedAnalysisTextSchema)
});

export const paperConceptSchema = z.object({
  id: z.string().min(1),
  canonicalName: z.string().min(1),
  aliases: z.array(z.string().min(1)),
  category: conceptCategorySchema,
  paperSpecificDescription: z.string().min(1),
  importance: conceptImportanceSchema,
  provenance: analysisProvenanceSchema
});

export const argumentNodeSchema = z.object({
  id: z.string().min(1),
  kind: argumentNodeKindSchema,
  statement: z.string().min(1),
  provenance: analysisProvenanceSchema
});

export const argumentRelationSchema = z.object({
  id: z.string().min(1),
  sourceNodeId: z.string().min(1),
  targetNodeId: z.string().min(1),
  type: argumentRelationTypeSchema,
  explanation: z.string().min(1).optional(),
  confidence: z.number().min(0).max(1)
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

export const analysisMetadataSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  generatedAt: z.string().datetime(),
  pipelineVersion: z.string().min(1),
  promptVersions: z.object({
    overview: z.string().min(1),
    concepts: z.string().min(1),
    arguments: z.string().min(1)
  }),
  durationMs: z.number().nonnegative().optional(),
  stageDurationsMs: z
    .object({
      overview: z.number().nonnegative().optional(),
      concepts: z.number().nonnegative().optional(),
      arguments: z.number().nonnegative().optional()
    })
    .optional()
});

export const analysisStageStatusSchema = z.object({
  stage: analysisStageSchema,
  status: z.enum(["pending", "running", "completed", "partial", "failed"]),
  message: z.string().min(1).optional(),
  retryable: z.boolean().optional()
});

export const groundingIssueSchema = z.object({
  code: z.enum([
    "UNKNOWN_PAPER",
    "UNKNOWN_SECTION",
    "UNKNOWN_BLOCK",
    "BLOCK_SECTION_MISMATCH",
    "INVALID_OFFSET",
    "TEXT_MISMATCH",
    "UNKNOWN_ARGUMENT_NODE",
    "DUPLICATE_ID",
    "EMPTY_REQUIRED_FIELD",
    "MISSING_SOURCE"
  ]),
  path: z.string(),
  message: z.string().min(1),
  severity: z.enum(["warning", "error"])
});

export const paperAnalysisSchema = z.object({
  id: z.string().min(1),
  paperId: z.string().min(1),
  document: paperStructureSchema,
  overview: paperOverviewSchema.nullable(),
  concepts: z.array(paperConceptSchema),
  argumentNodes: z.array(argumentNodeSchema),
  argumentRelations: z.array(argumentRelationSchema),
  annotations: z.array(paperAnnotationSchema),
  metadata: analysisMetadataSchema,
  stageStatuses: z.array(analysisStageStatusSchema),
  validationWarnings: z.array(groundingIssueSchema)
});

export const rawSourceReferenceSchema = z
  .object({
    sectionId: z.string().min(1),
    blockId: z.string().min(1),
    startOffset: z.number().int().nonnegative().optional(),
    endOffset: z.number().int().nonnegative().optional(),
    selectedText: z.string().min(1).optional()
  })
  .strict();

export const rawProvenanceSchema = z
  .object({
    sources: z.array(rawSourceReferenceSchema).min(1),
    basis: analysisBasisSchema,
    confidence: z.number().min(0).max(1)
  })
  .strict();

const rawGroundedAnalysisTextSchema = z
  .object({
    text: z.string().min(1),
    provenance: rawProvenanceSchema
  })
  .strict();

export const rawOverviewOutputSchema = z
  .object({
    objective: rawGroundedAnalysisTextSchema,
    researchQuestion: rawGroundedAnalysisTextSchema,
    coreContributions: z.array(rawGroundedAnalysisTextSchema),
    methodSummary: z.array(rawGroundedAnalysisTextSchema),
    mainFindings: z.array(rawGroundedAnalysisTextSchema),
    limitations: z.array(rawGroundedAnalysisTextSchema)
  })
  .strict();

const rawConceptSchema = z
  .object({
    localId: z.string().min(1),
    canonicalName: z.string().min(1),
    aliases: z.array(z.string().min(1)),
    category: conceptCategorySchema,
    paperSpecificDescription: z.string().min(1),
    importance: conceptImportanceSchema,
    provenance: rawProvenanceSchema
  })
  .strict();

export const rawConceptOutputSchema = z.object({ concepts: z.array(rawConceptSchema) }).strict();

const rawArgumentNodeSchema = z
  .object({
    localId: z.string().min(1),
    kind: argumentNodeKindSchema,
    statement: z.string().min(1),
    provenance: rawProvenanceSchema
  })
  .strict();

const rawArgumentRelationSchema = z
  .object({
    localId: z.string().min(1),
    sourceLocalId: z.string().min(1),
    targetLocalId: z.string().min(1),
    type: argumentRelationTypeSchema,
    explanation: z.string().min(1).optional(),
    confidence: z.number().min(0).max(1)
  })
  .strict();

export const rawArgumentOutputSchema = z
  .object({
    nodes: z.array(rawArgumentNodeSchema),
    relations: z.array(rawArgumentRelationSchema)
  })
  .strict();

export const analysisStagePatchMetadataSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  generatedAt: z.string().datetime(),
  durationMs: z.number().nonnegative(),
  promptVersion: z.string().min(1)
});

const analysisStagePatchBaseShape = {
  paperId: z.string().min(1),
  status: analysisStageStatusSchema,
  warnings: z.array(groundingIssueSchema),
  annotations: z.array(paperAnnotationSchema),
  metadata: analysisStagePatchMetadataSchema
};

export const analysisStagePatchSchema = z.discriminatedUnion("stage", [
  z.object({
    ...analysisStagePatchBaseShape,
    stage: z.literal("overview"),
    overview: paperOverviewSchema
  }),
  z.object({
    ...analysisStagePatchBaseShape,
    stage: z.literal("concepts"),
    concepts: z.array(paperConceptSchema)
  }),
  z.object({
    ...analysisStagePatchBaseShape,
    stage: z.literal("arguments"),
    argumentNodes: z.array(argumentNodeSchema),
    argumentRelations: z.array(argumentRelationSchema)
  })
]);

export type RawSourceReference = z.infer<typeof rawSourceReferenceSchema>;
export type RawProvenance = z.infer<typeof rawProvenanceSchema>;
export type RawOverviewOutput = z.infer<typeof rawOverviewOutputSchema>;
export type RawConceptOutput = z.infer<typeof rawConceptOutputSchema>;
export type RawArgumentOutput = z.infer<typeof rawArgumentOutputSchema>;
