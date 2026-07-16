import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import { getSectionText } from "@/modules/paper-structure/service";
import type {
  PaperBlock,
  PaperBlockKind,
  PaperSection,
  PaperStructure,
  ParseWarning
} from "@/modules/paper-structure/types";
import { paperIngestionInputSchema } from "./schemas";
import type { PaperIngestionInput, PaperIngestionService } from "./types";

const knownHeadingTitles = new Set([
  "abstract",
  "acknowledgements",
  "acknowledgments",
  "background",
  "bibliography",
  "conclusion",
  "conclusions",
  "discussion",
  "experiments",
  "introduction",
  "limitations",
  "method",
  "methodology",
  "methods",
  "references",
  "related work",
  "results"
]);

function stablePart(value: string): string {
  let hash = 2166136261;
  for (const character of value.normalize("NFKC")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function stableId(prefix: string, value: string): string {
  return `${prefix}_${stablePart(value)}`;
}

interface ParsedHeading {
  level: number;
  normalizedTitle: string;
  title: string;
}

interface PendingSection extends ParsedHeading {
  headingText?: string;
  contentLines: string[];
}

function normalizeHeadingTitle(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function parseHeading(line: string): ParsedHeading | null {
  const numberedHeading = /^(\d+(?:\.\d+)*)(?:[.)])?\s+(.+)$/.exec(line);
  if (numberedHeading) {
    const title = normalizeHeadingTitle(numberedHeading[2]);
    if (title.length > 0 && title.length <= 120 && !/[.!?]$/.test(title)) {
      return {
        level: numberedHeading[1].split(".").length,
        normalizedTitle: title.toLocaleLowerCase(),
        title
      };
    }
  }

  const title = normalizeHeadingTitle(line);
  if (knownHeadingTitles.has(title.toLocaleLowerCase())) {
    return { level: 1, normalizedTitle: title.toLocaleLowerCase(), title };
  }

  return null;
}

function isPlausibleTitle(line: string): boolean {
  return (
    line.length <= 160 &&
    !/[.!?;:]$/.test(line) &&
    parseHeading(line) === null &&
    !isFormula(line) &&
    !/^\[\d+\]\s+/.test(line)
  );
}

function isFormula(line: string): boolean {
  const identifier = String.raw`[A-Za-z]\w*`;
  const number = String.raw`[+-]?(?:\d+(?:\.\d+)?|\.\d+)`;
  const argument = `(?:${identifier}|${number})`;
  const atom = `(?:${identifier}(?:\\s*\\(\\s*${argument}(?:\\s*,\\s*${argument})*\\s*\\))?|${number})`;
  const expression = `${atom}(?:\\s*[+*/^·×÷-]\\s*${atom})*`;
  const comparison = "(?:==|!=|<=|>=|=|<|>|≈|≠|≤|≥)";
  const standaloneEquation = new RegExp(
    `^\\s*${expression}\\s*${comparison}\\s*${expression}\\s*$`
  );
  const hasComparison = new RegExp(comparison).test(line);
  const hasExplicitMathNotation = /[∑∫√]|\\(?:frac|sum|int|sqrt)\b/.test(line);

  return standaloneEquation.test(line) || (hasComparison && hasExplicitMathNotation);
}

function blockKindFor(line: string, section: PendingSection): PaperBlockKind {
  if (["references", "bibliography"].includes(section.normalizedTitle)) {
    return "reference";
  }
  if (isFormula(line)) {
    return "formula";
  }
  if (section.normalizedTitle === "abstract") {
    return "abstract";
  }
  return "paragraph";
}

function structureRawText(text: string): PaperStructure {
  const normalizedText = text.replace(/\r\n?/g, "\n").trim();
  const lines = normalizedText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const firstHeadingIndex = lines.findIndex((line) => parseHeading(line) !== null);
  const titleSearchEnd = firstHeadingIndex >= 0 ? firstHeadingIndex : lines.length;
  const titleIndex = lines.findIndex(
    (line, index) => index < titleSearchEnd && isPlausibleTitle(line)
  );
  const title = titleIndex >= 0 ? lines[titleIndex] : "Untitled Research Paper";
  const contentLines = lines.filter((_, index) => index !== titleIndex);
  const parseWarnings: ParseWarning[] = [];

  if (titleIndex < 0) {
    parseWarnings.push({
      code: "TITLE_UNCERTAIN",
      message: "No plausible paper title was detected."
    });
  }

  const pendingSections: PendingSection[] = [];
  let currentSection: PendingSection | undefined;

  for (const line of contentLines) {
    const heading = parseHeading(line);
    if (heading) {
      currentSection = { ...heading, headingText: line, contentLines: [] };
      pendingSections.push(currentSection);
      continue;
    }

    if (!currentSection) {
      currentSection = {
        level: 1,
        normalizedTitle: "body",
        title: "Body",
        contentLines: []
      };
      pendingSections.push(currentSection);
    }
    currentSection.contentLines.push(line);
  }

  const hasDetectedHeading = pendingSections.some((section) => section.headingText !== undefined);
  if (!hasDetectedHeading) {
    parseWarnings.push({
      code: "FALLBACK_SECTION",
      message: "No section headings were detected; all text was retained in a fallback section."
    });
  }

  if (pendingSections.length === 0) {
    pendingSections.push({
      level: 1,
      normalizedTitle: "body",
      title: "Body",
      contentLines: [title]
    });
  }

  const paperId = stableId("paper", normalizedText);
  const sections: PaperSection[] = [];
  const blocks: PaperBlock[] = [];

  for (const [sectionOrder, pendingSection] of pendingSections.entries()) {
    const sectionId = stableId(
      "section",
      `${paperId}:${sectionOrder}:${pendingSection.level}:${pendingSection.normalizedTitle}`
    );
    const sectionBlocks: PaperBlock[] = [];
    const rawBlocks: Array<{ kind: PaperBlockKind; text: string }> = [];

    if (pendingSection.headingText) {
      rawBlocks.push({ kind: "heading", text: pendingSection.headingText });
    }
    rawBlocks.push(
      ...pendingSection.contentLines.map((line) => ({
        kind: blockKindFor(line, pendingSection),
        text: line
      }))
    );

    for (const [blockOrder, block] of rawBlocks.entries()) {
      const id = stableId(
        "block",
        `${paperId}:${sectionId}:${blockOrder}:${block.kind}:${block.text}`
      );
      sectionBlocks.push({
        ...block,
        id,
        paperId,
        sectionId,
        order: blockOrder
      });
    }

    blocks.push(...sectionBlocks);
    sections.push({
      id: sectionId,
      paperId,
      title: pendingSection.title,
      normalizedTitle: pendingSection.normalizedTitle,
      order: sectionOrder,
      level: pendingSection.level,
      blockIds: sectionBlocks.map((block) => block.id)
    });
  }

  const provisionalPaper: PaperStructure = {
    id: paperId,
    title,
    sections,
    blocks,
    parseWarnings,
    createdAt: new Date().toISOString()
  };
  const abstractSection = sections.find((section) => section.normalizedTitle === "abstract");
  const abstract = abstractSection ? getSectionText(provisionalPaper, abstractSection) : undefined;

  return abstract ? { ...provisionalPaper, abstract } : provisionalPaper;
}

export class RawTextIngestionService implements PaperIngestionService {
  async ingest(input: PaperIngestionInput): Promise<PaperStructure> {
    const parsed = paperIngestionInputSchema.parse(input);
    return paperStructureSchema.parse(structureRawText(parsed.text));
  }
}
