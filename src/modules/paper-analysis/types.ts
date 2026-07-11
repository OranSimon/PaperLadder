import type { Concept } from "@/modules/concept-extraction/types";
import type { PaperStructure } from "@/modules/paper-structure/types";

export type AnnotationType = "concept" | "claim" | "evidence";
export type ArgumentNodeType =
  "research_problem" | "premise" | "claim" | "evidence" | "inference" | "conclusion" | "limitation";
export type ConceptCategory = "core" | "methods" | "mathematical" | "experiments_metrics";
export type ConceptImportance = "high" | "medium" | "supporting";

export interface SourceAnchor {
  paperId: string;
  sectionId: string;
  blockId: string;
  startOffset?: number;
  endOffset?: number;
  quote: string;
  originId?: string;
}

export interface PaperBlock {
  id: string;
  kind: "paragraph";
  text: string;
}

export interface AnalyzedPaperSection {
  id: string;
  title: string;
  blocks: PaperBlock[];
  conceptCount: number;
  claimCount: number;
}

export interface AnalysisItem {
  id: string;
  label: string;
  summary: string;
  source: SourceAnchor;
}

export interface ArgumentNode {
  id: string;
  type: ArgumentNodeType;
  title: string;
  summary: string;
  source: SourceAnchor;
  relation?: string;
  children: ArgumentNode[];
}

export interface PaperConceptMention {
  id: string;
  conceptId?: string;
  name: string;
  description: string;
  category: ConceptCategory;
  importance: ConceptImportance;
  source: SourceAnchor;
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

export interface PaperAnalysis {
  id: string;
  paperId: string;
  document: {
    id: string;
    title: string;
    authors: string[];
    year: number;
    venue: string;
    sections: AnalyzedPaperSection[];
  };
  overview: {
    researchQuestion: AnalysisItem;
    contributions: AnalysisItem[];
    method: AnalysisItem;
    findings: AnalysisItem[];
    limitations: AnalysisItem[];
  };
  arguments: ArgumentNode[];
  concepts: PaperConceptMention[];
  annotations: PaperAnnotation[];
}

export interface PaperAnalysisInput {
  paper: PaperStructure;
  concepts: Concept[];
  originalText: string;
}
