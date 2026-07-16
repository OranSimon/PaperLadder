import type { z } from "zod";
import type { Brand } from "@/modules/shared/ids";
import {
  paperBlockKindSchema,
  paperBlockSchema,
  paperSchema,
  paperSectionSchema,
  paperStructureSchema,
  parseWarningSchema,
  sourceAnchorSchema
} from "./schemas";

export type PaperId = Brand<string, "PaperId">;
export type PaperSectionId = Brand<string, "PaperSectionId">;
export type PaperBlockKind = z.infer<typeof paperBlockKindSchema>;
export type PaperBlock = z.infer<typeof paperBlockSchema>;
export type PaperSection = z.infer<typeof paperSectionSchema>;
export type ParseWarning = z.infer<typeof parseWarningSchema>;
export type SourceAnchor = z.infer<typeof sourceAnchorSchema>;
export type PaperStructure = z.infer<typeof paperStructureSchema>;
export type Paper = z.infer<typeof paperSchema>;
