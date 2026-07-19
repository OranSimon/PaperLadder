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

export interface RecognizedPaperHeading {
  level: number;
  normalizedTitle: string;
  title: string;
}

export function normalizeHeadingTitle(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function recognizePaperHeading(value: string): RecognizedPaperHeading | null {
  const numberedHeading = /^(\d+(?:\.\d+)*)(?:[.)])?\s+(.+)$/.exec(value);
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

  const title = normalizeHeadingTitle(value);
  if (knownHeadingTitles.has(title.toLocaleLowerCase())) {
    return { level: 1, normalizedTitle: title.toLocaleLowerCase(), title };
  }

  return null;
}
