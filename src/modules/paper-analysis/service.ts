import type {
  AnalysisStagePatch,
  PaperAnalysis,
  PaperAnalysisInput,
  RetryableAnalysisStage
} from "./types";

export interface PaperAnalysisProvider {
  analyze(input: PaperAnalysisInput): Promise<PaperAnalysis>;
  analyzeStage(
    input: PaperAnalysisInput,
    stage: RetryableAnalysisStage
  ): Promise<AnalysisStagePatch>;
}
