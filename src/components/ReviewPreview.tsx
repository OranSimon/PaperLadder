"use client";

import type { ReviewCard } from "@/modules/review-system/types";

export function ReviewPreview({
  cards,
  onGenerate
}: {
  cards: ReviewCard[];
  onGenerate: () => void;
}) {
  return (
    <section className="panel">
      <div className="panel-heading horizontal">
        <div>
          <p className="eyebrow">Review</p>
          <h2>Cards</h2>
        </div>
        <button type="button" onClick={onGenerate}>
          Refresh
        </button>
      </div>
      <div className="review-list">
        {cards.length === 0 ? <p className="muted">No review cards yet.</p> : null}
        {cards.map((card) => (
          <article key={card.id} className="review-card">
            <p>{card.prompt}</p>
            <span>{card.type}</span>
          </article>
        ))}
      </div>
    </section>
  );
}
