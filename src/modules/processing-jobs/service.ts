import type { ProcessingJob, ProcessingJobState } from "./types";

export interface ProcessingJobRepository {
  create(kind: ProcessingJob["kind"]): Promise<ProcessingJob>;
  updateState(id: string, state: ProcessingJobState, errorMessage?: string): Promise<ProcessingJob>;
  get(id: string): Promise<ProcessingJob | null>;
}
