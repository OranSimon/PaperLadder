import type { PaperStructure } from "@/modules/paper-structure/types";
import { ValidationError } from "@/modules/shared/errors";
import { repositories, resetRepositories } from "@/server/repositories";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { explainUnfamiliarConcept } from "../explainUnfamiliarConcept";
import { extractConceptsForPaper } from "../extractConceptsForPaper";
import { generateReviewCards } from "../generateReviewCards";
import { ingestPaperText } from "../ingestPaperText";
import { updateUserConceptFamiliarity } from "../updateUserConceptFamiliarity";

describe("server use-cases", () => {
  beforeEach(() => {
    resetRepositories();
  });

  function makePaper(input: {
    id: string;
    title: string;
    sectionId: string;
    sectionTitle: string;
    paragraphs: string[];
  }): PaperStructure {
    return {
      id: input.id,
      title: input.title,
      abstract: `${input.title} abstract`,
      sections: [
        {
          id: input.sectionId,
          title: input.sectionTitle,
          paragraphs: input.paragraphs,
          sourceSpan: {
            sectionId: input.sectionId,
            paragraphIndex: 0,
            startOffset: 0,
            endOffset: input.paragraphs[0]?.length ?? 0
          }
        }
      ],
      createdAt: new Date().toISOString()
    };
  }

  it("rejects malformed paper input for extractConceptsForPaper through validation", async () => {
    await expect(
      extractConceptsForPaper({
        userId: "user_extract_invalid",
        paper: null as never
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects invalid text for ingestPaperText before creating a job", async () => {
    const createSpy = vi.spyOn(repositories.processingJobs, "create");

    await expect(ingestPaperText({ text: "                    " })).rejects.toBeInstanceOf(
      ValidationError
    );

    expect(createSpy).not.toHaveBeenCalled();
    createSpy.mockRestore();
  });

  it("rejects malformed concept input for explainUnfamiliarConcept through validation", async () => {
    await expect(
      explainUnfamiliarConcept({
        userId: "user_explain_invalid",
        concept: null as never
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("stores child concepts and returns child states from explainUnfamiliarConcept", async () => {
    const conceptId = `concept_parent_${Date.now()}`;
    const userId = `user_explain_${Date.now()}`;

    const result = await explainUnfamiliarConcept({
      userId,
      concept: {
        id: conceptId,
        name: "Attention",
        description: "A mechanism for weighting context.",
        sourceSpans: []
      }
    });

    const storedChildConcepts = await repositories.conceptGraph.listChildConcepts(conceptId);

    expect(result.childConcepts).toHaveLength(2);
    expect(result.childConcepts.every((child) => child.state === null)).toBe(true);
    expect(storedChildConcepts.map((concept) => concept.id)).toEqual(
      expect.arrayContaining(result.childConcepts.map(({ concept }) => concept.id))
    );
  });

  it("returns only concepts extracted during the current paper extraction via singleton wiring", async () => {
    const suffix = `${Date.now()}`;
    const userId = `user_extract_scope_${suffix}`;

    await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `paper_one_${suffix}`,
        title: "Paper One",
        sectionId: `section_one_${suffix}`,
        sectionTitle: `Paper One Section ${suffix}`,
        paragraphs: ["Attention and transformer methods are introduced here."]
      })
    });

    const result = await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `paper_two_${suffix}`,
        title: "Paper Two",
        sectionId: `section_two_${suffix}`,
        sectionTitle: `Paper Two Section ${suffix}`,
        paragraphs: ["Retrieval uses embeddings with cosine similarity and cross entropy."]
      })
    });

    const extractedDescriptions = result.concepts.map(({ concept }) => concept.description);

    expect(extractedDescriptions).toEqual(
      expect.arrayContaining([
        `Mock concept extracted from the Paper Two Section ${suffix} section.`
      ])
    );
    expect(extractedDescriptions).not.toContain(
      `Mock concept extracted from the Paper One Section ${suffix} section.`
    );
  });

  it("generates review cards from the active paper ladder and active child concepts only", async () => {
    const suffix = `${Date.now()}`;
    const userId = `user_review_scope_${suffix}`;

    const firstPaper = await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `review_paper_one_${suffix}`,
        title: "Review Paper One",
        sectionId: `review_section_one_${suffix}`,
        sectionTitle: `Review Paper One Section ${suffix}`,
        paragraphs: ["Attention and transformer methods are introduced here."]
      })
    });

    const activePaper = await extractConceptsForPaper({
      userId,
      paper: makePaper({
        id: `review_paper_two_${suffix}`,
        title: "Review Paper Two",
        sectionId: `review_section_two_${suffix}`,
        sectionTitle: `Review Paper Two Section ${suffix}`,
        paragraphs: ["Retrieval uses embeddings with cosine similarity and cross entropy."]
      })
    });

    const activeConcept = activePaper.concepts.find(
      ({ concept }) => concept.name === "Retrieval"
    )?.concept;
    const knownConcept = activePaper.concepts.find(
      ({ concept }) => concept.name === "Embedding"
    )?.concept;
    const reviewConcept = activePaper.concepts.find(
      ({ concept }) => concept.name === "Cosine Similarity"
    )?.concept;

    expect(activeConcept).toBeDefined();
    expect(knownConcept).toBeDefined();
    expect(reviewConcept).toBeDefined();

    await explainUnfamiliarConcept({ userId, concept: activeConcept! });
    await explainUnfamiliarConcept({ userId, concept: activeConcept! });

    await repositories.userKnowledge.setConceptState({
      userId,
      conceptId: knownConcept!.id,
      state: "known"
    });
    await repositories.userKnowledge.setConceptState({
      userId,
      conceptId: reviewConcept!.id,
      state: "needs_review"
    });

    const result = await generateReviewCards({ userId });
    const cardConceptIds = result.cards.map((card) => card.conceptId);
    const cardAnswers = result.cards.map((card) => card.answer);

    expect(cardAnswers).not.toContain(
      `Mock concept extracted from the Review Paper One Section ${suffix} section.`
    );
    expect(cardConceptIds).toContain(reviewConcept!.id);
    expect(cardConceptIds).not.toContain(knownConcept!.id);
    expect(result.cards.filter((card) => card.prompt.includes("Softmax"))).toHaveLength(1);
    expect(
      result.cards.filter((card) => card.prompt.includes("Vector Representation"))
    ).toHaveLength(1);
    expect(firstPaper.concepts.some(({ concept }) => cardConceptIds.includes(concept.id))).toBe(
      false
    );
  });

  it("keeps active review scope isolated for interleaved users", async () => {
    const suffix = `${Date.now()}`;
    const userA = `user_review_a_${suffix}`;
    const userB = `user_review_b_${suffix}`;

    const paperA = await extractConceptsForPaper({
      userId: userA,
      paper: makePaper({
        id: `paper_a_${suffix}`,
        title: "Paper A",
        sectionId: `section_a_${suffix}`,
        sectionTitle: `Paper A Section ${suffix}`,
        paragraphs: ["Retrieval uses embeddings with cosine similarity and cross entropy."]
      })
    });

    const paperB = await extractConceptsForPaper({
      userId: userB,
      paper: makePaper({
        id: `paper_b_${suffix}`,
        title: "Paper B",
        sectionId: `section_b_${suffix}`,
        sectionTitle: `Paper B Section ${suffix}`,
        paragraphs: ["Attention and transformer methods are introduced here."]
      })
    });

    const retrievalConceptA = paperA.concepts.find(
      ({ concept }) => concept.name === "Retrieval"
    )?.concept;
    const knownConceptA = paperA.concepts.find(
      ({ concept }) => concept.name === "Embedding"
    )?.concept;
    const reviewConceptA = paperA.concepts.find(
      ({ concept }) => concept.name === "Cosine Similarity"
    )?.concept;
    const knownConceptB = paperB.concepts.find(
      ({ concept }) => concept.name === "Transformer"
    )?.concept;

    expect(retrievalConceptA).toBeDefined();
    expect(knownConceptA).toBeDefined();
    expect(reviewConceptA).toBeDefined();
    expect(knownConceptB).toBeDefined();

    await explainUnfamiliarConcept({ userId: userA, concept: retrievalConceptA! });

    await repositories.userKnowledge.setConceptState({
      userId: userA,
      conceptId: knownConceptA!.id,
      state: "known"
    });
    await repositories.userKnowledge.setConceptState({
      userId: userA,
      conceptId: reviewConceptA!.id,
      state: "needs_review"
    });
    await repositories.userKnowledge.setConceptState({
      userId: userB,
      conceptId: knownConceptB!.id,
      state: "known"
    });

    const reviewA = await generateReviewCards({ userId: userA });
    const reviewB = await generateReviewCards({ userId: userB });
    const reviewAConceptIds = reviewA.cards.map((card) => card.conceptId);
    const reviewBConceptIds = reviewB.cards.map((card) => card.conceptId);
    const reviewAAnswers = reviewA.cards.map((card) => card.answer);
    const reviewBAnswers = reviewB.cards.map((card) => card.answer);

    expect(reviewAConceptIds).toContain(reviewConceptA!.id);
    expect(reviewAConceptIds).not.toContain(knownConceptA!.id);
    expect(reviewA.cards.filter((card) => card.prompt.includes("Softmax"))).toHaveLength(1);
    expect(
      reviewA.cards.filter((card) => card.prompt.includes("Vector Representation"))
    ).toHaveLength(1);
    expect(paperB.concepts.some(({ concept }) => reviewAConceptIds.includes(concept.id))).toBe(
      false
    );
    expect(reviewAAnswers).not.toContain(
      `Mock concept extracted from the Paper B Section ${suffix} section.`
    );

    expect(reviewBConceptIds).not.toContain(knownConceptB!.id);
    expect(reviewB.cards.some((card) => card.prompt.includes("Softmax"))).toBe(false);
    expect(reviewB.cards.some((card) => card.prompt.includes("Vector Representation"))).toBe(false);
    expect(paperA.concepts.some(({ concept }) => reviewBConceptIds.includes(concept.id))).toBe(
      false
    );
    expect(reviewBAnswers).not.toContain(
      `Mock concept extracted from the Paper A Section ${suffix} section.`
    );
  });

  it("rejects malformed input for generateReviewCards through validation", async () => {
    await expect(generateReviewCards({ userId: "" })).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects malformed input for updateUserConceptFamiliarity through validation", async () => {
    await expect(
      updateUserConceptFamiliarity({
        userId: "user_familiarity_invalid",
        conceptId: "",
        state: "seen"
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
