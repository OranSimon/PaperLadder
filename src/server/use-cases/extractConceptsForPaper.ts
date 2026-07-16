import type { Concept } from "@/modules/concept-extraction/types";
import { getSectionBlocks } from "@/modules/paper-structure/service";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { repositories, setActivePaperConceptIds } from "../repositories";
import { extractConceptsForPaperInputSchema, parseUseCaseInput } from "./validation";

export async function extractConceptsForPaper(input: { userId: string; paper: PaperStructure }) {
  const parsed = parseUseCaseInput(extractConceptsForPaperInputSchema, input);
  const extractedConcepts: Concept[] = [];

  for (const section of parsed.paper.sections) {
    const extraction = await repositories.conceptExtractor.extractFromPaperSection({
      paperId: parsed.paper.id,
      sectionId: section.id,
      sectionTitle: section.title,
      blocks: getSectionBlocks(parsed.paper, section)
    });
    await repositories.conceptGraph.addConcepts(extraction.concepts);
    await repositories.conceptGraph.addRelations(extraction.relations);
    extractedConcepts.push(...extraction.concepts);
  }

  const concepts = [...new Map(extractedConcepts.map((concept) => [concept.id, concept])).values()];
  setActivePaperConceptIds(
    parsed.userId,
    concepts.map((concept) => concept.id)
  );
  const states = await Promise.all(
    concepts.map(async (concept) => ({
      concept,
      state: await repositories.userKnowledge.getConceptState(parsed.userId, concept.id)
    }))
  );

  return { concepts: states };
}
