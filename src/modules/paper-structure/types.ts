import type { z } from "zod";
import type { Brand } from "@/modules/shared/ids";
import {
  paperSchema,
  paperSectionSchema,
  paperStructureSchema,
  sourceSpanSchema
} from "./schemas";

export type PaperId = Brand<string, "PaperId">;
export type PaperSectionId = Brand<string, "PaperSectionId">;
export type SourceSpan = z.infer<typeof sourceSpanSchema>;
export type PaperSection = z.infer<typeof paperSectionSchema>;
export type PaperStructure = z.infer<typeof paperStructureSchema>;
export type Paper = z.infer<typeof paperSchema>;
