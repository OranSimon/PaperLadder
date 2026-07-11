import type { PaperAnalysis, SourceAnchor } from "@/modules/paper-analysis/types";

export type InquiryType =
  | "term"
  | "mechanism"
  | "logic"
  | "evidence"
  | "formula"
  | "comparison"
  | "application"
  | "critique"
  | "association"
  | "freeform";

export interface SuggestedFollowUp {
  id: string;
  question: string;
  type: InquiryType;
}

export interface InquiryAnswer {
  summary: string;
  reasoningChain: string[];
  involvedConcepts: string[];
  supportingSources: SourceAnchor[];
  suggestedFollowUps: SuggestedFollowUp[];
  source: SourceAnchor;
}

export interface InquiryAnswerInput {
  question: string;
  type: InquiryType;
  source: SourceAnchor;
  analysis: PaperAnalysis;
  parentInquiryNodeId?: string;
}

export interface InquiryNode {
  id: string;
  question: string;
  type: InquiryType;
  answer: InquiryAnswer;
  source: SourceAnchor;
  children: InquiryNode[];
}

export interface LearningInquiry {
  id: string;
  originalQuestion: string;
  type: InquiryType;
  source: SourceAnchor;
  answer: InquiryAnswer;
  tree: InquiryNode;
  resolution: "resolved" | "open";
  savedKnowledgeId?: string;
}

export type KnowledgeType =
  | "concept_note"
  | "paper_specific_insight"
  | "open_question"
  | "comparison"
  | "personal_application";

export interface KnowledgeCandidate {
  id: string;
  inquiryId: string;
  type: KnowledgeType;
  title: string;
  source: SourceAnchor;
  question: string;
  reasoningChain: string[];
  relatedConcepts: string[];
}
