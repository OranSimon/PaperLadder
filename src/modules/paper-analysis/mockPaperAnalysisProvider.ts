import { paperAnalysisSchema } from "./schemas";
import { bundledSamplePaperText } from "./mockPaperAnalysisData";
import type { PaperAnalysisProvider } from "./service";
import type {
  AnalysisItem,
  ConceptCategory,
  ConceptImportance,
  PaperAnalysis,
  PaperAnalysisInput,
  PaperBlock,
  SourceAnchor
} from "./types";

function stablePart(value: string): string {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function blockId(sectionId: string, index: number, text: string): string {
  return `block_${stablePart(`${sectionId}:${index}:${text}`)}`;
}

function firstSentence(text: string): string {
  const sentence = text.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim();
  return sentence || text.trim();
}

function conceptCategory(name: string): ConceptCategory {
  const normalized = name.toLowerCase();
  if (/loss|similarity|entropy|probability|equation|matrix/.test(normalized)) return "mathematical";
  if (/metric|benchmark|accuracy|precision|recall|experiment/.test(normalized)) {
    return "experiments_metrics";
  }
  if (/method|model|retrieval|embedding|training/.test(normalized)) return "methods";
  return "core";
}

function conceptImportance(index: number): ConceptImportance {
  if (index === 0) return "high";
  if (index < 3) return "medium";
  return "supporting";
}

function blockLocalSpan(
  paragraphs: string[],
  paragraphIndex: number,
  startOffset: number,
  endOffset: number
): { paragraphIndex: number; startOffset: number; endOffset: number } {
  const indexedParagraph = paragraphs[paragraphIndex];
  if (paragraphIndex !== 0 || endOffset <= indexedParagraph.length) {
    return { paragraphIndex, startOffset, endOffset };
  }

  let joinedOffset = 0;
  for (const [index, paragraph] of paragraphs.entries()) {
    const paragraphEnd = joinedOffset + paragraph.length;
    if (startOffset >= joinedOffset && endOffset <= paragraphEnd) {
      return {
        paragraphIndex: index,
        startOffset: startOffset - joinedOffset,
        endOffset: endOffset - joinedOffset
      };
    }
    joinedOffset = paragraphEnd + 2;
  }

  return { paragraphIndex, startOffset, endOffset };
}

export class MockPaperAnalysisProvider implements PaperAnalysisProvider {
  async analyze(input: PaperAnalysisInput): Promise<PaperAnalysis> {
    const { paper, concepts, originalText } = input;
    const blocksBySection = new Map<string, PaperBlock[]>();
    const sections = paper.sections.map((section) => {
      const blocks = section.paragraphs.map((text, index) => ({
        id: blockId(section.id, index, text),
        kind: "paragraph" as const,
        text
      }));
      blocksBySection.set(section.id, blocks);
      return {
        id: section.id,
        title: section.title,
        blocks,
        conceptCount: concepts.filter((concept) =>
          concept.sourceSpans.some((span) => span.sectionId === section.id)
        ).length,
        claimCount: blocks.length > 0 ? 1 : 0
      };
    });

    const firstSection = paper.sections[0];
    const firstBlock = blocksBySection.get(firstSection.id)![0];
    const baseAnchor: SourceAnchor = {
      paperId: paper.id,
      sectionId: firstSection.id,
      blockId: firstBlock.id,
      quote: firstSentence(firstBlock.text)
    };
    const item = (
      key: string,
      label: string,
      summary: string,
      source = baseAnchor
    ): AnalysisItem => ({
      id: `analysis_item_${stablePart(`${paper.id}:${key}`)}`,
      label,
      summary,
      source
    });

    const isTransformerSample = originalText.trim() === bundledSamplePaperText;
    const sourceSummary = firstSentence(firstBlock.text);
    const researchQuestion = item(
      "research-question",
      "Research question",
      isTransformerSample
        ? "Can attention replace recurrence while improving sequence-model quality and parallelism?"
        : `What problem does the paper address in ${firstSection.title}?`
    );
    const contribution = item(
      "contribution",
      "Primary contribution",
      isTransformerSample
        ? "The paper presents an attention-based sequence architecture without recurrent layers."
        : `The paper's primary contribution is introduced by: ${sourceSummary}`
    );
    const method = item(
      "method",
      "Method",
      isTransformerSample
        ? "The method uses attention to model sequence relationships and enable parallel computation."
        : `The method is summarized from the opening of ${firstSection.title}: ${sourceSummary}`
    );
    const finding = item(
      "finding",
      "Key finding",
      isTransformerSample
        ? "Removing recurrence improves parallelization while retaining expressive sequence modeling."
        : `The paper reports the following central observation: ${sourceSummary}`
    );
    const limitation = item(
      "limitation",
      "Limitation",
      "This deterministic analysis does not infer limitations beyond those stated in the source."
    );

    const conceptMentions = concepts.flatMap((concept, conceptIndex) => {
      const spans = concept.sourceSpans.length > 0 ? concept.sourceSpans : [undefined];
      return spans.map((span, spanIndex) => {
        const section = span
          ? paper.sections.find((candidate) => candidate.id === span.sectionId)
          : firstSection;
        const resolvedSection = section ?? firstSection;
        const blocks = blocksBySection.get(resolvedSection.id)!;
        const localSpan = span
          ? blockLocalSpan(
              resolvedSection.paragraphs,
              span.paragraphIndex,
              span.startOffset,
              span.endOffset
            )
          : undefined;
        const resolvedBlock = localSpan
          ? (blocks[localSpan.paragraphIndex] ?? blocks[0])
          : blocks[0];
        const hasMatchingSpan = Boolean(section && localSpan && blocks[localSpan.paragraphIndex]);
        const startOffset = hasMatchingSpan ? localSpan!.startOffset : undefined;
        const endOffset = hasMatchingSpan ? localSpan!.endOffset : undefined;
        const quote =
          startOffset !== undefined && endOffset !== undefined
            ? resolvedBlock.text.slice(startOffset, endOffset)
            : firstSentence(resolvedBlock.text);
        return {
          id: `concept_mention_${stablePart(`${concept.id}:${resolvedSection.id}:${spanIndex}`)}`,
          conceptId: concept.id,
          name: concept.name,
          description: concept.description,
          category: conceptCategory(concept.name),
          importance: conceptImportance(conceptIndex),
          source: {
            paperId: paper.id,
            sectionId: resolvedSection.id,
            blockId: resolvedBlock.id,
            startOffset,
            endOffset,
            quote,
            originId: concept.id
          }
        };
      });
    });

    const claimAnchor = baseAnchor;
    const evidenceSection =
      paper.sections.find((section) => section.paragraphs.length > 1) ?? firstSection;
    const evidenceBlocks = blocksBySection.get(evidenceSection.id)!;
    const evidenceBlock = evidenceBlocks[1] ?? evidenceBlocks[0];
    const evidenceAnchor: SourceAnchor = {
      paperId: paper.id,
      sectionId: evidenceSection.id,
      blockId: evidenceBlock.id,
      quote: firstSentence(evidenceBlock.text)
    };
    const claimArgumentId = `argument_${stablePart(`${paper.id}:claim`)}`;
    const evidenceArgumentId = `argument_${stablePart(`${paper.id}:evidence`)}`;

    const analysis: PaperAnalysis = {
      id: `analysis_${stablePart(paper.id)}`,
      paperId: paper.id,
      document: {
        id: `document_${stablePart(paper.id)}`,
        title: isTransformerSample ? "Attention Is All You Need" : paper.title,
        authors: isTransformerSample
          ? ["Ashish Vaswani", "Noam Shazeer", "Niki Parmar", "Jakob Uszkoreit"]
          : [],
        year: isTransformerSample ? 2017 : new Date(paper.createdAt).getUTCFullYear(),
        venue: isTransformerSample ? "NeurIPS" : "Unknown venue",
        sections
      },
      overview: {
        researchQuestion,
        contributions: [contribution],
        method,
        findings: [finding],
        limitations: [limitation]
      },
      arguments: [
        {
          id: claimArgumentId,
          type: "claim",
          title: "Central claim",
          summary: finding.summary,
          source: claimAnchor,
          children: [
            {
              id: evidenceArgumentId,
              type: "evidence",
              title: "Supporting evidence",
              summary: firstSentence(evidenceBlock.text),
              source: evidenceAnchor,
              relation: "supports",
              children: []
            }
          ]
        }
      ],
      concepts: conceptMentions,
      annotations: [
        ...conceptMentions.map((mention) => ({
          id: `annotation_${stablePart(`${mention.id}:concept`)}`,
          type: "concept" as const,
          label: mention.name,
          source: mention.source,
          target: { kind: "concept" as const, itemId: mention.id }
        })),
        {
          id: `annotation_${stablePart(`${paper.id}:claim`)}`,
          type: "claim",
          label: "Central claim",
          source: claimAnchor,
          target: { kind: "argument", itemId: claimArgumentId }
        },
        {
          id: `annotation_${stablePart(`${paper.id}:evidence`)}`,
          type: "evidence",
          label: "Supporting evidence",
          source: evidenceAnchor,
          target: { kind: "argument", itemId: evidenceArgumentId }
        }
      ]
    };

    return paperAnalysisSchema.parse(analysis);
  }
}
