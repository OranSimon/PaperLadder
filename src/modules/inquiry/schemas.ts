import { paperAnalysisSchema, sourceAnchorSchema } from "@/modules/paper-analysis/schemas";
import { z } from "zod";
import type { InquiryNode } from "./types";

export const inquiryTypeSchema = z.enum([
  "term",
  "mechanism",
  "logic",
  "evidence",
  "formula",
  "comparison",
  "application",
  "critique",
  "association",
  "freeform"
]);

export const suggestedFollowUpSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  type: inquiryTypeSchema
});

export const inquiryAnswerSchema = z.object({
  summary: z.string().min(1),
  reasoningChain: z.array(z.string().min(1)),
  involvedConcepts: z.array(z.string().min(1)),
  supportingSources: z.array(sourceAnchorSchema),
  suggestedFollowUps: z.array(suggestedFollowUpSchema),
  source: sourceAnchorSchema
});

export const inquiryAnswerInputSchema = z.object({
  question: z.string().min(1),
  type: inquiryTypeSchema,
  source: sourceAnchorSchema,
  analysis: paperAnalysisSchema,
  parentInquiryNodeId: z.string().min(1).optional()
});

export const inquiryNodeSchema: z.ZodType<InquiryNode> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    question: z.string().min(1),
    type: inquiryTypeSchema,
    answer: inquiryAnswerSchema,
    source: sourceAnchorSchema,
    children: z.array(inquiryNodeSchema)
  })
);

export const learningInquirySchema = z.object({
  id: z.string().min(1),
  originalQuestion: z.string().min(1),
  type: inquiryTypeSchema,
  source: sourceAnchorSchema,
  answer: inquiryAnswerSchema,
  tree: inquiryNodeSchema,
  resolution: z.enum(["resolved", "open"]),
  savedKnowledgeId: z.string().min(1).optional()
});

export const knowledgeTypeSchema = z.enum([
  "concept_note",
  "paper_specific_insight",
  "open_question",
  "comparison",
  "personal_application"
]);

export const knowledgeCandidateSchema = z.object({
  id: z.string().min(1),
  inquiryId: z.string().min(1),
  type: knowledgeTypeSchema,
  title: z.string().min(1),
  source: sourceAnchorSchema,
  question: z.string().min(1),
  reasoningChain: z.array(z.string().min(1)),
  relatedConcepts: z.array(z.string().min(1))
});
