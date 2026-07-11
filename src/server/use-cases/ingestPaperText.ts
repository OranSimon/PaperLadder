import { repositories } from "../repositories";
import { ingestPaperTextInputSchema, parseUseCaseInput } from "./validation";

export async function ingestPaperText(input: { text: string }) {
  const parsed = parseUseCaseInput(ingestPaperTextInputSchema, input);
  const job = await repositories.processingJobs.create("paper_ingestion");
  await repositories.processingJobs.updateState(job.id, "processing");
  try {
    const paper = await repositories.ingestionService.ingest({
      kind: "raw_text",
      text: parsed.text
    });
    const completedJob = await repositories.processingJobs.updateState(job.id, "completed");
    return { paper, job: completedJob };
  } catch (error) {
    await repositories.processingJobs.updateState(
      job.id,
      "failed",
      error instanceof Error ? error.message : "Unknown ingestion error"
    );
    throw error;
  }
}
