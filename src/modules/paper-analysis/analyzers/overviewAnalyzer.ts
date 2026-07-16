import type { StructuredGenerationProvider } from "@/modules/llm/provider";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { validateOverviewGrounding } from "../grounding/validator";
import type { GroundingIssue } from "../grounding/types";
import { normalizeOverview } from "../normalization";
import { overviewOperationSettings } from "../operationConfig";
import { buildOverviewPrompt, type GroundedPaperInput } from "../prompts/overviewPrompt";
import { OVERVIEW_PROMPT_VERSION } from "../prompts/promptVersions";
import { paperOverviewSchema, rawOverviewOutputSchema, type RawOverviewOutput } from "../schemas";
import type { AnalysisStageStatus, PaperOverview } from "../types";
import { runGroundedStage } from "./runGroundedStage";
import type { GroundedStageDefinition } from "./types";

export interface OverviewAnalysisResult {
  overview: PaperOverview;
  status: AnalysisStageStatus;
  warnings: GroundingIssue[];
  durationMs: number;
}

const overviewStageDefinition: GroundedStageDefinition<RawOverviewOutput, PaperOverview> = {
  stage: "overview",
  schemaName: OVERVIEW_PROMPT_VERSION,
  rawSchema: rawOverviewOutputSchema,
  outputSchema: paperOverviewSchema,
  buildMessages: buildOverviewPrompt,
  validate: validateOverviewGrounding,
  normalize: normalizeOverview,
  settings: overviewOperationSettings
};

export class OverviewAnalyzer {
  constructor(private readonly provider: StructuredGenerationProvider) {}

  async analyze(paper: PaperStructure, input: GroundedPaperInput): Promise<OverviewAnalysisResult> {
    const result = await runGroundedStage(this.provider, paper, input, overviewStageDefinition);
    return {
      overview: result.output,
      status: {
        stage: "overview",
        status: result.warnings.length === 0 ? "completed" : "partial"
      },
      warnings: result.warnings,
      durationMs: result.durationMs
    };
  }
}
