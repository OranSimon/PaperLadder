import type { PaperStructure, SourceAnchor } from "@/modules/paper-structure/types";
import type { GroundingIssue } from "./grounding/types";

export type { SourceAnchor } from "@/modules/paper-structure/types";

export type AnalysisBasis = "explicit_statement" | "model_inference";
export type AnalysisStage = "structure" | "overview" | "concepts" | "arguments";
export type RetryableAnalysisStage = Exclude<AnalysisStage, "structure">;
export type AnnotationType = "concept" | "claim" | "evidence";

export interface AnalysisProvenance {
  sourceAnchors: SourceAnchor[];
  basis: AnalysisBasis;
  confidence: number;
}

export interface GroundedAnalysisText {
  id: string;
  text: string;
  provenance: AnalysisProvenance;
}

export interface PaperOverview {
  objective: GroundedAnalysisText;
  researchQuestion: GroundedAnalysisText;
  coreContributions: GroundedAnalysisText[];
  methodSummary: GroundedAnalysisText[];
  mainFindings: GroundedAnalysisText[];
  limitations: GroundedAnalysisText[];
}

export interface PaperConcept {
  id: string;
  canonicalName: string;
  aliases: string[];
  category:
    | "core_concept"
    | "method"
    | "mathematical_concept"
    | "metric"
    | "dataset"
    | "experimental_concept"
    | "other";
  paperSpecificDescription: string;
  importance: "high" | "medium" | "low";
  provenance: AnalysisProvenance;
}

export interface ArgumentNode {
  id: string;
  kind:
    | "research_problem"
    | "premise"
    | "claim"
    | "evidence"
    | "inference"
    | "conclusion"
    | "limitation";
  statement: string;
  provenance: AnalysisProvenance;
}

export interface ArgumentRelation {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  type: "SUPPORTS" | "JUSTIFIES" | "DERIVES_FROM" | "EVALUATES" | "QUALIFIES" | "CONTRADICTS";
  explanation?: string;
  confidence: number;
}

export type AnalysisTarget =
  { kind: "concept"; itemId: string } | { kind: "argument"; itemId: string };

export interface PaperAnnotation {
  id: string;
  type: AnnotationType;
  label: string;
  source: SourceAnchor;
  target: AnalysisTarget;
}

export interface AnalysisMetadata {
  provider: string;
  model: string;
  generatedAt: string;
  pipelineVersion: string;
  promptVersions: { overview: string; concepts: string; arguments: string };
  durationMs?: number;
  stageDurationsMs?: Partial<Record<RetryableAnalysisStage, number>>;
}

export interface AnalysisStageStatus {
  stage: AnalysisStage;
  status: "pending" | "running" | "completed" | "partial" | "failed";
  message?: string;
  retryable?: boolean;
}

export interface PaperAnalysis {
  id: string;
  paperId: string;
  document: PaperStructure;
  overview: PaperOverview | null;
  concepts: PaperConcept[];
  argumentNodes: ArgumentNode[];
  argumentRelations: ArgumentRelation[];
  annotations: PaperAnnotation[];
  metadata: AnalysisMetadata;
  stageStatuses: AnalysisStageStatus[];
  validationWarnings: GroundingIssue[];
}

export interface AnalysisStagePatchMetadata {
  provider: string;
  model: string;
  generatedAt: string;
  durationMs: number;
  promptVersion: string;
}

type AnalysisStagePatchBase = {
  paperId: string;
  status: AnalysisStageStatus;
  warnings: GroundingIssue[];
  annotations: PaperAnnotation[];
  metadata: AnalysisStagePatchMetadata;
};

export type AnalysisStagePatch =
  | (AnalysisStagePatchBase & { stage: "overview"; overview: PaperOverview })
  | (AnalysisStagePatchBase & { stage: "concepts"; concepts: PaperConcept[] })
  | (AnalysisStagePatchBase & {
      stage: "arguments";
      argumentNodes: ArgumentNode[];
      argumentRelations: ArgumentRelation[];
    });

export interface PaperAnalysisInput {
  paper: PaperStructure;
  originalText: string;
}
