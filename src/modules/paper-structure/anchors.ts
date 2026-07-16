import type { PaperBlock, PaperSection, PaperStructure, SourceAnchor } from "./types";

export type SourceAnchorIssueCode =
  | "UNKNOWN_PAPER"
  | "UNKNOWN_SECTION"
  | "UNKNOWN_BLOCK"
  | "BLOCK_SECTION_MISMATCH"
  | "INVALID_OFFSET"
  | "TEXT_MISMATCH";

export interface SourceAnchorIssue {
  code: SourceAnchorIssueCode;
  message: string;
}

export interface ResolvedSourceAnchor {
  anchor: SourceAnchor;
  section: PaperSection;
  block: PaperBlock;
  text: string;
}

export function validateSourceAnchor(
  paper: PaperStructure,
  anchor: SourceAnchor
): SourceAnchorIssue[] {
  const issues: SourceAnchorIssue[] = [];
  if (anchor.paperId !== paper.id) {
    issues.push({ code: "UNKNOWN_PAPER", message: `Unknown paper: ${anchor.paperId}` });
  }

  const section = paper.sections.find(
    (candidate) => candidate.id === anchor.sectionId && candidate.paperId === paper.id
  );
  if (section === undefined) {
    issues.push({ code: "UNKNOWN_SECTION", message: `Unknown section: ${anchor.sectionId}` });
  }

  const block = paper.blocks.find(
    (candidate) => candidate.id === anchor.blockId && candidate.paperId === paper.id
  );
  if (block === undefined) {
    issues.push({ code: "UNKNOWN_BLOCK", message: `Unknown block: ${anchor.blockId}` });
  }

  if (
    section !== undefined &&
    block !== undefined &&
    (block.sectionId !== section.id || !section.blockIds.includes(block.id))
  ) {
    issues.push({
      code: "BLOCK_SECTION_MISMATCH",
      message: `Block ${block.id} does not belong to section ${section.id}`
    });
  }

  const { startOffset, endOffset } = anchor;
  const hasStartOffset = startOffset !== undefined;
  const hasEndOffset = endOffset !== undefined;
  const offsetsArePaired = hasStartOffset === hasEndOffset;
  const offsetsAreValidNumbers =
    (startOffset === undefined ||
      (Number.isInteger(startOffset) && Number.isFinite(startOffset) && startOffset >= 0)) &&
    (endOffset === undefined ||
      (Number.isInteger(endOffset) && Number.isFinite(endOffset) && endOffset >= 0));
  const spanIsOrdered =
    startOffset === undefined || endOffset === undefined || endOffset >= startOffset;
  const spanIsWithinBlock =
    block === undefined ||
    startOffset === undefined ||
    endOffset === undefined ||
    (startOffset <= block.text.length && endOffset <= block.text.length);
  const offsetsAreValid =
    offsetsArePaired && offsetsAreValidNumbers && spanIsOrdered && spanIsWithinBlock;

  if (!offsetsAreValid) {
    issues.push({ code: "INVALID_OFFSET", message: "Anchor offsets are invalid for the block" });
  }

  if (
    block !== undefined &&
    offsetsAreValid &&
    startOffset !== undefined &&
    endOffset !== undefined &&
    anchor.selectedText !== undefined &&
    block.text.slice(startOffset, endOffset) !== anchor.selectedText
  ) {
    issues.push({
      code: "TEXT_MISMATCH",
      message: "Selected text does not match the anchored span"
    });
  }

  return issues;
}

export function resolveSourceAnchor(
  paper: PaperStructure,
  anchor: SourceAnchor
): ResolvedSourceAnchor | null {
  if (validateSourceAnchor(paper, anchor).length > 0) {
    return null;
  }

  const section = paper.sections.find(
    (candidate) => candidate.id === anchor.sectionId && candidate.paperId === paper.id
  );
  const block = paper.blocks.find(
    (candidate) => candidate.id === anchor.blockId && candidate.paperId === paper.id
  );
  if (section === undefined || block === undefined) {
    return null;
  }

  const text =
    anchor.startOffset === undefined || anchor.endOffset === undefined
      ? block.text
      : block.text.slice(anchor.startOffset, anchor.endOffset);

  return { anchor, section, block, text };
}
