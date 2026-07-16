import type { z } from "zod";
import type { LLMMessage, StructuredGenerationSettings } from "@/modules/llm/types";
import type { PaperStructure } from "@/modules/paper-structure/types";
import type { GroundingValidationResult } from "../grounding/types";
import type { GroundedPaperInput } from "../prompts/overviewPrompt";
import type { RetryableAnalysisStage } from "../types";

export interface GroundedStageDefinition<TRaw, TOutput> {
  stage: RetryableAnalysisStage;
  schemaName: string;
  rawSchema: z.ZodType<TRaw>;
  outputSchema: z.ZodType<TOutput>;
  buildMessages(input: GroundedPaperInput): LLMMessage[];
  validate(paper: PaperStructure, raw: TRaw): GroundingValidationResult<TRaw>;
  normalize(paper: PaperStructure, raw: TRaw): TOutput;
  settings: StructuredGenerationSettings;
}
