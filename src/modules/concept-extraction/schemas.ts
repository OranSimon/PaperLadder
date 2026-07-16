import { z } from "zod";
import { sourceAnchorSchema } from "@/modules/paper-structure/schemas";

export const conceptSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  sourceAnchors: z.array(sourceAnchorSchema)
});

export const conceptRelationTypeSchema = z.enum([
  "PREREQUISITE_OF",
  "RELATED_TO",
  "USED_IN_PAPER",
  "EXPLAINS_METHOD",
  "ALIAS_OF",
  "CHILD_CONCEPT_OF"
]);

export const conceptRelationSchema = z.object({
  id: z.string().min(1),
  fromConceptId: z.string().min(1),
  toConceptId: z.string().min(1),
  type: conceptRelationTypeSchema
});

export const conceptExtractionResultSchema = z.object({
  concepts: z.array(conceptSchema),
  relations: z.array(conceptRelationSchema)
});
