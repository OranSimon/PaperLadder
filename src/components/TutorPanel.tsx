"use client";

import type { TutorExplanation } from "@/modules/tutor-agent/types";

export function TutorPanel({ explanation }: { explanation: TutorExplanation | null }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <p className="eyebrow">Tutor</p>
        <h2>Explanation</h2>
      </div>
      {explanation ? (
        <div className="tutor-body">
          <h3>{explanation.title}</h3>
          <p>{explanation.explanation}</p>
          {explanation.examples.length > 0 ? (
            <ul>
              {explanation.examples.map((example) => (
                <li key={example}>{example}</li>
              ))}
            </ul>
          ) : null}
          {explanation.formulas.length > 0 ? (
            <div className="formula-list">
              {explanation.formulas.map((formula) => (
                <code key={formula}>{formula}</code>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="muted">Select Explain on a concept to see a targeted mock explanation.</p>
      )}
    </section>
  );
}
