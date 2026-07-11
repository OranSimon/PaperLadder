import { z } from "zod";
import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { MockInquiryAnswerProvider } from "@/modules/inquiry/mockInquiryAnswerProvider";
import type { InquiryAnswerProvider } from "@/modules/inquiry/service";
import { MockPaperAnalysisProvider } from "@/modules/paper-analysis/mockPaperAnalysisProvider";
import type { PaperAnalysisProvider } from "@/modules/paper-analysis/service";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import { processingJobSchema } from "@/modules/processing-jobs/schemas";
import { makeId } from "@/modules/shared/ids";

export { bundledSamplePaperText as samplePaperText } from "@/modules/paper-analysis/mockPaperAnalysisData";

export interface WorkspaceDependencies {
  paperAnalysisProvider: PaperAnalysisProvider;
  inquiryAnswerProvider: InquiryAnswerProvider;
  makeId(prefix: string): string;
}

export const paperIngestionResponseSchema = z.object({
  paper: paperStructureSchema,
  job: processingJobSchema
});

export const conceptExtractionResponseSchema = z.object({
  concepts: z.array(
    z.object({
      concept: conceptSchema,
      state: z.unknown().nullable()
    })
  )
});

export const defaultWorkspaceDependencies: WorkspaceDependencies = {
  paperAnalysisProvider: new MockPaperAnalysisProvider(),
  inquiryAnswerProvider: new MockInquiryAnswerProvider(),
  makeId
};
