import type { PaperSection } from "./types";

export function getSectionText(section: PaperSection): string {
  return section.paragraphs.join("\n\n");
}
