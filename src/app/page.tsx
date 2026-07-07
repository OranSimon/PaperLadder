"use client";

import { useState } from "react";
import { z } from "zod";
import { ConceptList } from "@/components/ConceptList";
import type { ConceptWithState } from "@/components/ConceptCard";
import { PaperInput } from "@/components/PaperInput";
import { ReviewPreview } from "@/components/ReviewPreview";
import { TutorPanel } from "@/components/TutorPanel";
import type { Concept } from "@/modules/concept-extraction/types";
import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { reviewCardSchema } from "@/modules/review-system/schemas";
import type { ReviewCard } from "@/modules/review-system/types";
import { tutorExplanationSchema } from "@/modules/tutor-agent/schemas";
import type { TutorExplanation } from "@/modules/tutor-agent/types";
import { userConceptStateSchema } from "@/modules/user-knowledge/schemas";
import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";

const conceptWithStateSchema = z.object({
  concept: conceptSchema,
  state: userConceptStateSchema.nullable()
});

const paperResponseSchema = z.object({
  paper: paperStructureSchema
});

const conceptsResponseSchema = z.object({
  concepts: z.array(conceptWithStateSchema)
});

const conceptStateResponseSchema = z.object({
  state: userConceptStateSchema
});

const tutorResponseSchema = z.object({
  explanation: tutorExplanationSchema,
  childConcepts: z.array(conceptWithStateSchema)
});

const reviewResponseSchema = z.object({
  cards: z.array(reviewCardSchema)
});

const starterText =
  "Abstract\n\nWe study transformer attention for retrieval augmented generation.\n\nMethod\n\nThe model uses embeddings, cosine similarity, and a cross entropy objective.";

export default function HomePage() {
  const [paperText, setPaperText] = useState(starterText);
  const [paper, setPaper] = useState<PaperStructure | null>(null);
  const [concepts, setConcepts] = useState<ConceptWithState[]>([]);
  const [childConceptsByParentId, setChildConceptsByParentId] = useState<
    Record<string, ConceptWithState[]>
  >({});
  const [explanation, setExplanation] = useState<TutorExplanation | null>(null);
  const [reviewCards, setReviewCards] = useState<ReviewCard[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  async function buildLadder() {
    setIsBusy(true);
    setChildConceptsByParentId({});
    setExplanation(null);
    setReviewCards([]);
    try {
      const paperResponse = await fetch("/api/papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: paperText })
      });
      const paperResult = paperResponseSchema.parse(await paperResponse.json());
      setPaper(paperResult.paper);

      const conceptsResponse = await fetch("/api/concepts/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paper: paperResult.paper })
      });
      const conceptsResult = conceptsResponseSchema.parse(await conceptsResponse.json());
      setConcepts(conceptsResult.concepts);
    } finally {
      setIsBusy(false);
    }
  }

  async function updateState(conceptId: string, state: UserConceptFamiliarity) {
    const response = await fetch("/api/concepts/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conceptId, state })
    });
    const result = conceptStateResponseSchema.parse(await response.json());

    setConcepts((items) =>
      items.map((item) => (item.concept.id === conceptId ? { ...item, state: result.state } : item))
    );
    setChildConceptsByParentId((groups) =>
      Object.fromEntries(
        Object.entries(groups).map(([parentId, children]) => [
          parentId,
          children.map((item) =>
            item.concept.id === conceptId ? { ...item, state: result.state } : item
          )
        ])
      )
    );
  }

  async function explainConcept(concept: Concept) {
    const response = await fetch("/api/tutor/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ concept })
    });
    const result = tutorResponseSchema.parse(await response.json());
    setExplanation(result.explanation);
    setChildConceptsByParentId((groups) => ({
      ...groups,
      [concept.id]: result.childConcepts
    }));
  }

  async function generateReview() {
    const response = await fetch("/api/review", { method: "POST" });
    const result = reviewResponseSchema.parse(await response.json());
    setReviewCards(result.cards);
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="hero">
          <p className="eyebrow">PaperLadder Phase 0</p>
          <h1>Turn a paper into a prerequisite ladder.</h1>
          <p className="lede">
            Paste research text, extract mock concepts, mark what you know, and drill into what
            blocks understanding.
          </p>
        </header>

        <div className="grid">
          <PaperInput
            value={paperText}
            isBusy={isBusy}
            onChange={setPaperText}
            onSubmit={buildLadder}
          />
          <ConceptList
            concepts={concepts}
            childConceptsByParentId={childConceptsByParentId}
            onStateChange={updateState}
            onExplain={explainConcept}
          />
          <TutorPanel explanation={explanation} />
          <ReviewPreview cards={reviewCards} onGenerate={generateReview} />
        </div>

        {paper ? <p className="paper-status">Loaded: {paper.title}</p> : null}
      </section>
    </main>
  );
}
