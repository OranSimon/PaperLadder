import type {
  InquiryNode,
  InquiryType,
  KnowledgeCandidate,
  LearningInquiry
} from "@/modules/inquiry/types";
import type {
  AnalysisStagePatch,
  AnnotationType,
  PaperAnalysis,
  RetryableAnalysisStage,
  SourceAnchor
} from "@/modules/paper-analysis/types";
import type { PaperAnalysisSource } from "@/modules/paper-ingestion/analysisSource";

export type AnalysisTab = "overview" | "arguments" | "concepts" | "interactions";
export type SidebarMode = "analysis" | "inquiry";

export type PendingInquiryRequest =
  | ({ kind: "root" } & { question: string; type: InquiryType; source: SourceAnchor })
  | ({
      kind: "followUp";
      inquiryId: string;
      parentNodeId: string;
    } & { question: string; type: InquiryType; source: SourceAnchor });

export interface WorkspaceState {
  mode: "import" | "workspace";
  status: "idle" | "analyzing" | "answering" | "ready" | "error";
  paperText: string;
  analysis: PaperAnalysis | null;
  analysisSource: PaperAnalysisSource | null;
  retryingAnalysisStage: RetryableAnalysisStage | null;
  activeSectionId: string | null;
  activeTab: AnalysisTab;
  annotationVisibility: Record<AnnotationType, boolean>;
  selectedAnalysisItemId: string | null;
  selectedSourceAnchor: SourceAnchor | null;
  sidebarMode: SidebarMode;
  activeInquiryId: string | null;
  inquiries: LearningInquiry[];
  knowledgeCandidates: KnowledgeCandidate[];
  pendingInquiry: PendingInquiryRequest | null;
  error: string | null;
}

export type WorkspaceAction =
  | { type: "paperTextChanged"; value: string }
  | { type: "analysisStarted" }
  | { type: "analysisCancelled" }
  | { type: "analysisSucceeded"; analysis: PaperAnalysis; source: PaperAnalysisSource }
  | { type: "analysisFailed"; message: string }
  | { type: "analysisStageRetryStarted"; stage: RetryableAnalysisStage }
  | { type: "analysisStageRetrySucceeded"; patch: AnalysisStagePatch }
  | {
      type: "analysisStageRetryFailed";
      stage: RetryableAnalysisStage;
      message: string;
    }
  | { type: "tabSelected"; tab: AnalysisTab }
  | { type: "annotationToggled"; annotationType: AnnotationType }
  | {
      type: "analysisItemSelected";
      itemId: string;
      tab: AnalysisTab;
      source: SourceAnchor;
    }
  | { type: "sourceFocused"; source: SourceAnchor }
  | { type: "inquiryStarted"; request: PendingInquiryRequest }
  | { type: "inquiryOpened"; inquiry: LearningInquiry }
  | { type: "inquiryFailed"; message: string }
  | {
      type: "followUpAdded";
      inquiryId: string;
      parentNodeId: string;
      node: InquiryNode;
    }
  | { type: "inquiryClosed" }
  | { type: "inquiryReopened"; inquiryId: string }
  | { type: "knowledgeSaved"; candidate: KnowledgeCandidate };
