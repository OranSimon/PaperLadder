import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { paperIngestionInputSchema } from "./schemas";
import type { PaperIngestionInput, PaperIngestionService } from "./types";

export class MockRawTextIngestionService implements PaperIngestionService {
  async ingest(input: PaperIngestionInput): Promise<PaperStructure> {
    const parsed = parseOrThrow(paperIngestionInputSchema, input);
    const chunks = parsed.text
      .split(/\n{2,}/)
      .map((chunk) => chunk.trim())
      .filter(Boolean);

    const paragraphs = chunks.length > 0 ? chunks : [parsed.text.trim()];
    const paperId = makeId("paper");
    const midpoint = Math.max(1, Math.ceil(paragraphs.length / 2));
    const sectionGroups = [
      { title: "Abstract", paragraphs: paragraphs.slice(0, midpoint) },
      { title: "Method", paragraphs: paragraphs.slice(midpoint) }
    ].filter((section) => section.paragraphs.length > 0);

    const sections = sectionGroups.map((section) => {
      const id = makeId("section");
      return {
        id,
        title: section.title,
        paragraphs: section.paragraphs,
        sourceSpan: {
          sectionId: id,
          paragraphIndex: 0,
          startOffset: 0,
          endOffset: section.paragraphs.join("\n\n").length
        }
      };
    });

    return parseOrThrow(paperStructureSchema, {
      id: paperId,
      title: "Untitled Research Paper",
      abstract: sections[0]?.paragraphs.join("\n\n"),
      sections,
      createdAt: new Date().toISOString()
    });
  }
}
