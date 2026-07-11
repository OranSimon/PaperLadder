import type { PaperAnalysis, PaperAnalysisInput } from "./types";

export interface PaperAnalysisProvider {
  analyze(input: PaperAnalysisInput): Promise<PaperAnalysis>;
}
