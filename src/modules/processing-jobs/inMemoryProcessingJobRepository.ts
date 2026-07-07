import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { processingJobSchema } from "./schemas";
import type { ProcessingJobRepository } from "./service";
import type { ProcessingJob, ProcessingJobState } from "./types";

export class InMemoryProcessingJobRepository implements ProcessingJobRepository {
  private readonly jobs = new Map<string, ProcessingJob>();

  async create(kind: ProcessingJob["kind"]): Promise<ProcessingJob> {
    const now = new Date().toISOString();
    const job = parseOrThrow(processingJobSchema, {
      id: makeId("job"),
      kind,
      state: "queued",
      createdAt: now,
      updatedAt: now
    });
    this.jobs.set(job.id, job);
    return job;
  }

  async updateState(
    id: string,
    state: ProcessingJobState,
    errorMessage?: string
  ): Promise<ProcessingJob> {
    const current = this.jobs.get(id);
    if (!current) {
      throw new Error(`Processing job not found: ${id}`);
    }
    const updated = parseOrThrow(processingJobSchema, {
      ...current,
      state,
      updatedAt: new Date().toISOString(),
      errorMessage
    });
    this.jobs.set(id, updated);
    return updated;
  }

  async get(id: string): Promise<ProcessingJob | null> {
    return this.jobs.get(id) ?? null;
  }
}
