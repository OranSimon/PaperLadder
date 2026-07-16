import type { PaperStructure } from "@/modules/paper-structure/types";
import type { RawOverviewOutput } from "../schemas";
import type { GroundingIssue } from "./types";

export type OverviewCompletenessInput = Pick<
  RawOverviewOutput,
  "methodSummary" | "mainFindings" | "limitations"
>;

type OverviewCollection = keyof OverviewCompletenessInput;

const requirements: Array<{ field: OverviewCollection; title: RegExp }> = [
  { field: "methodSummary", title: /\b(?:methods?|methodology|experimental\s+setup)\b/i },
  {
    field: "mainFindings",
    title: /\b(?:results?|findings?|experiments?|evaluation)\b/i
  },
  { field: "limitations", title: /\blimitations?\b/i }
];

function sectionHasSourceContent(paper: PaperStructure, blockIds: string[]): boolean {
  const ids = new Set(blockIds);
  return paper.blocks.some(
    (block) => ids.has(block.id) && block.kind !== "heading" && block.text.trim().length > 0
  );
}

export function validateOverviewCompleteness(
  paper: PaperStructure,
  overview: OverviewCompletenessInput
): GroundingIssue[] {
  return requirements.flatMap(({ field, title }) => {
    const requiresField = paper.sections.some((section) => {
      const sectionTitle = section.normalizedTitle ?? section.title;
      return (
        title.test(sectionTitle.normalize("NFKC")) &&
        sectionHasSourceContent(paper, section.blockIds)
      );
    });
    if (!requiresField || overview[field].length > 0) return [];
    return [
      {
        code: "EMPTY_REQUIRED_FIELD" as const,
        path: field,
        message: `Overview ${field} is required for a named source section.`,
        severity: "error" as const
      }
    ];
  });
}
