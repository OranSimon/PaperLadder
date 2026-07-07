import { z } from "zod";

export const paperIngestionInputSchema = z.object({
  kind: z.literal("raw_text"),
  text: z.string().trim().min(20, "Paste at least 20 characters of paper text")
});
