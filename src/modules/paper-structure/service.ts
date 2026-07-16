import type { PaperBlock, PaperSection, PaperStructure } from "./types";

export function getSectionBlocks(paper: PaperStructure, section: PaperSection): PaperBlock[] {
  const blockById = new Map(paper.blocks.map((block) => [block.id, block]));
  return section.blockIds.flatMap((id) => {
    const block = blockById.get(id);
    return block === undefined ? [] : [block];
  });
}

export function getSectionText(paper: PaperStructure, section: PaperSection): string {
  return getSectionBlocks(paper, section)
    .filter((block) => block.kind !== "heading")
    .map((block) => block.text)
    .join("\n\n");
}
