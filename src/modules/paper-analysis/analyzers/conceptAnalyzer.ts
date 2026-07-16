import { z } from "zod";
import type { StructuredGenerationProvider } from "@/modules/llm/provider";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { validateConceptGrounding } from "../grounding/validator";
import type { GroundingIssue } from "../grounding/types";
import { normalizeConcepts } from "../normalization";
import { conceptOperationSettings } from "../operationConfig";
import { buildConceptPrompt } from "../prompts/conceptPrompt";
import type { GroundedPaperInput } from "../prompts/overviewPrompt";
import { CONCEPT_PROMPT_VERSION } from "../prompts/promptVersions";
import { paperConceptSchema, rawConceptOutputSchema, type RawConceptOutput } from "../schemas";
import type { AnalysisStageStatus, PaperConcept } from "../types";
import { runGroundedStage } from "./runGroundedStage";
import type { GroundedStageDefinition } from "./types";

export interface ConceptAnalysisResult {
  concepts: PaperConcept[];
  status: AnalysisStageStatus;
  warnings: GroundingIssue[];
  durationMs: number;
}

const conceptStageDefinition: GroundedStageDefinition<RawConceptOutput, PaperConcept[]> = {
  stage: "concepts",
  schemaName: CONCEPT_PROMPT_VERSION,
  rawSchema: rawConceptOutputSchema,
  outputSchema: z.array(paperConceptSchema),
  buildMessages: buildConceptPrompt,
  validate: validateConceptGrounding,
  normalize: normalizeConcepts,
  settings: conceptOperationSettings
};

export class ConceptAnalyzer {
  constructor(private readonly provider: StructuredGenerationProvider) {}

  async analyze(paper: PaperStructure, input: GroundedPaperInput): Promise<ConceptAnalysisResult> {
    const result = await runGroundedStage(this.provider, paper, input, conceptStageDefinition);
    return {
      concepts: result.output,
      status: {
        stage: "concepts",
        status: result.warnings.length === 0 ? "completed" : "partial"
      },
      warnings: result.warnings,
      durationMs: result.durationMs
    };
  }
}
