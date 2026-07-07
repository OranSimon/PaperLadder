import type { z } from "zod";
import type { processingJobSchema, processingJobStateSchema } from "./schemas";

export type ProcessingJobState = z.infer<typeof processingJobStateSchema>;
export type ProcessingJob = z.infer<typeof processingJobSchema>;
