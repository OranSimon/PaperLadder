import { z } from "zod";

export const processingJobStateSchema = z.enum(["queued", "processing", "completed", "failed"]);

export const processingJobSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("paper_ingestion"),
  state: processingJobStateSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  errorMessage: z.string().optional()
});
