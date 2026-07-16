import { z } from "zod";
import type { StructuredGenerationProvider } from "@/modules/llm/provider";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { validateArgumentGrounding } from "../grounding/validator";
import type { GroundingIssue } from "../grounding/types";
import { normalizeArguments } from "../normalization";
import { argumentOperationSettings } from "../operationConfig";
import { buildArgumentPrompt } from "../prompts/argumentPrompt";
import type { GroundedPaperInput } from "../prompts/overviewPrompt";
import { ARGUMENT_PROMPT_VERSION } from "../prompts/promptVersions";
import {
  argumentNodeSchema,
  argumentRelationSchema,
  rawArgumentOutputSchema,
  type RawArgumentOutput
} from "../schemas";
import type { AnalysisStageStatus, ArgumentNode, ArgumentRelation } from "../types";
import { runGroundedStage } from "./runGroundedStage";
import type { GroundedStageDefinition } from "./types";

interface NormalizedArgumentGraph {
  argumentNodes: ArgumentNode[];
  argumentRelations: ArgumentRelation[];
}

export interface ArgumentAnalysisResult extends NormalizedArgumentGraph {
  status: AnalysisStageStatus;
  warnings: GroundingIssue[];
  durationMs: number;
}

const normalizedArgumentGraphSchema = z
  .object({
    argumentNodes: z.array(argumentNodeSchema),
    argumentRelations: z.array(argumentRelationSchema)
  })
  .strict();

const argumentStageDefinition: GroundedStageDefinition<RawArgumentOutput, NormalizedArgumentGraph> =
  {
    stage: "arguments",
    schemaName: ARGUMENT_PROMPT_VERSION,
    rawSchema: rawArgumentOutputSchema,
    outputSchema: normalizedArgumentGraphSchema,
    buildMessages: buildArgumentPrompt,
    validate: validateArgumentGrounding,
    normalize: normalizeArguments,
    settings: argumentOperationSettings
  };

export class ArgumentAnalyzer {
  constructor(private readonly provider: StructuredGenerationProvider) {}

  async analyze(paper: PaperStructure, input: GroundedPaperInput): Promise<ArgumentAnalysisResult> {
    const result = await runGroundedStage(this.provider, paper, input, argumentStageDefinition);
    return {
      ...result.output,
      status: {
        stage: "arguments",
        status: result.warnings.length === 0 ? "completed" : "partial"
      },
      warnings: result.warnings,
      durationMs: result.durationMs
    };
  }
}
