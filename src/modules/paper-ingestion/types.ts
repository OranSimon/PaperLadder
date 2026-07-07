import type { z } from "zod";
import type { PaperStructure } from "@/modules/paper-structure/types";
import type { paperIngestionInputSchema } from "./schemas";

export type PaperIngestionInput = z.infer<typeof paperIngestionInputSchema>;

export interface PaperIngestionService {
  ingest(input: PaperIngestionInput): Promise<PaperStructure>;
}
