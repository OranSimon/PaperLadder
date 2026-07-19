import { extractedDocumentSchema } from "@/modules/document-extraction/schemas";
import type { ExtractedDocument } from "@/modules/document-extraction/types";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import { getSectionText } from "@/modules/paper-structure/service";
import type {
  PaperBlock,
  PaperBlockKind,
  PaperSection,
  PaperStructure,
  ParseWarning
} from "@/modules/paper-structure/types";
import { recognizePaperHeading, type RecognizedPaperHeading } from "./headingRecognition";
import { stableId } from "./stableIds";

interface OrderedExtractedBlock {
  kind: ExtractedDocument["pages"][number]["blocks"][number]["kind"];
  pageNumber: number;
  text: string;
}

interface PendingSection extends RecognizedPaperHeading {
  blocks: Array<{ kind: PaperBlockKind; pageNumber: number; text: string }>;
  hasHeading: boolean;
}

function orderedBlocks(document: ExtractedDocument): OrderedExtractedBlock[] {
  return [...document.pages]
    .sort((left, right) => left.pageNumber - right.pageNumber)
    .flatMap((page) =>
      page.blocks.map((block) => ({
        ...block,
        pageNumber: page.pageNumber,
        text: block.text.trim()
      }))
    )
    .filter((block) => block.text.length > 0);
}

export function extractedDocumentOriginalText(document: ExtractedDocument): string {
  return orderedBlocks(document)
    .map((block) => block.text)
    .join("\n");
}

function titleFromFileName(fileName: string): string {
  const title = fileName.replace(/\.pdf$/i, "").trim();
  return title || "Untitled Research Paper";
}

function blockKindFor(block: OrderedExtractedBlock, section: PendingSection): PaperBlockKind {
  switch (block.kind) {
    case "title":
      return "heading";
    case "formula":
      return "formula";
    case "caption":
      return "figure_caption";
    case "reference":
      return "reference";
    case "text":
    case "list":
      return section.normalizedTitle === "abstract" ? "abstract" : "paragraph";
  }
}

function fallbackSection(): PendingSection {
  return {
    level: 1,
    normalizedTitle: "body",
    title: "Body",
    blocks: [],
    hasHeading: false
  };
}

function structureExtractedDocument(document: ExtractedDocument): PaperStructure {
  const blocksInReadingOrder = orderedBlocks(document);
  const firstTitleBlock = blocksInReadingOrder.find((block) => block.kind === "title");
  const title = firstTitleBlock?.text ?? titleFromFileName(document.fileName);
  const parseWarnings: ParseWarning[] = [];
  const pendingSections: PendingSection[] = [];
  let currentSection: PendingSection | undefined;

  for (const block of blocksInReadingOrder) {
    const heading = block.kind === "title" ? recognizePaperHeading(block.text) : null;
    if (heading) {
      currentSection = { ...heading, blocks: [], hasHeading: true };
      pendingSections.push(currentSection);
    } else if (!currentSection) {
      currentSection = fallbackSection();
      pendingSections.push(currentSection);
    }

    currentSection.blocks.push({
      kind: blockKindFor(block, currentSection),
      pageNumber: block.pageNumber,
      text: block.text
    });
  }

  if (!pendingSections.some((section) => section.hasHeading)) {
    parseWarnings.push({
      code: "FALLBACK_SECTION",
      message:
        "No section headings were detected; all extracted content was retained in a fallback section."
    });
  }

  if (pendingSections.length === 0) {
    const section = fallbackSection();
    section.blocks.push({ kind: "heading", pageNumber: 1, text: title });
    pendingSections.push(section);
  }

  const documentIdentity = [
    document.fileName,
    ...blocksInReadingOrder.map((block) => `${block.pageNumber}:${block.kind}:${block.text}`)
  ].join("\n");
  const paperId = stableId("paper", documentIdentity);
  const sections: PaperSection[] = [];
  const blocks: PaperBlock[] = [];

  for (const [sectionOrder, pendingSection] of pendingSections.entries()) {
    const sectionId = stableId(
      "section",
      `${paperId}:${sectionOrder}:${pendingSection.level}:${pendingSection.normalizedTitle}`
    );
    const sectionBlocks = pendingSection.blocks.map((block, blockOrder) => ({
      ...block,
      id: stableId(
        "block",
        `${paperId}:${sectionId}:${blockOrder}:${block.kind}:${block.pageNumber}:${block.text}`
      ),
      paperId,
      sectionId,
      order: blockOrder
    }));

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

export class ExtractedDocumentIngestionService {
  async ingest(document: ExtractedDocument): Promise<PaperStructure> {
    const parsed = extractedDocumentSchema.parse(document);
    return paperStructureSchema.parse(structureExtractedDocument(parsed));
  }
}
