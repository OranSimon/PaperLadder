"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { KnowledgeCandidate, KnowledgeType, LearningInquiry } from "@/modules/inquiry/types";

interface SaveKnowledgeDialogProps {
  inquiry: LearningInquiry;
  onSave: (candidate: Omit<KnowledgeCandidate, "id">) => void;
  onClose: () => void;
}

const knowledgeTypes: Array<{ value: KnowledgeType; label: string }> = [
  { value: "concept_note", label: "Concept note" },
  { value: "paper_specific_insight", label: "Paper-specific insight" },
  { value: "open_question", label: "Open question" },
  { value: "comparison", label: "Comparison" },
  { value: "personal_application", label: "Personal application" }
];

export function SaveKnowledgeDialog({ inquiry, onSave, onClose }: SaveKnowledgeDialogProps) {
  const [title, setTitle] = useState(inquiry.originalQuestion);
  const [type, setType] = useState<KnowledgeType>("concept_note");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const supportsModalDialog =
    typeof HTMLDialogElement !== "undefined" &&
    typeof HTMLDialogElement.prototype.showModal === "function";

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (supportsModalDialog) dialogRef.current?.showModal();
    titleRef.current?.focus();

    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, [supportsModalDialog]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      inquiryId: inquiry.id,
      type,
      title: title.trim(),
      source: inquiry.source,
      question: inquiry.originalQuestion,
      reasoningChain: inquiry.answer.reasoningChain,
      relatedConcepts: inquiry.answer.involvedConcepts
    });
    onClose();
  }

  function handleFallbackKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") onClose();
  }

  const form = (
    <form method="dialog" onSubmit={handleSubmit}>
      <h2 id="save-knowledge-title">Save to knowledge base</h2>

      <label htmlFor="knowledge-title">Knowledge title</label>
      <input
        ref={titleRef}
        id="knowledge-title"
        value={title}
        required
        onChange={(event) => setTitle(event.target.value)}
      />

      <label htmlFor="knowledge-type">Knowledge type</label>
      <select
        id="knowledge-type"
        value={type}
        onChange={(event) => setType(event.target.value as KnowledgeType)}
      >
        {knowledgeTypes.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <dl className="knowledge-inclusions">
        <div>
          <dt>Included source</dt>
          <dd>{inquiry.source.selectedText ?? "Source passage"}</dd>
        </div>
        <div>
          <dt>Included question</dt>
          <dd>{inquiry.originalQuestion}</dd>
        </div>
        <div>
          <dt>Included reasoning chain</dt>
          <dd>{inquiry.answer.reasoningChain.join(" → ")}</dd>
        </div>
        <div>
          <dt>Related concepts</dt>
          <dd>{inquiry.answer.involvedConcepts.join(", ")}</dd>
        </div>
      </dl>

      <div className="knowledge-dialog-actions">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="primary-button">
          Save knowledge
        </button>
      </div>
    </form>
  );

  if (!supportsModalDialog) {
    return (
      <div
        role="dialog"
        aria-labelledby="save-knowledge-title"
        className="knowledge-dialog"
        onKeyDown={handleFallbackKeyDown}
      >
        {form}
      </div>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="save-knowledge-title"
      className="knowledge-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {form}
    </dialog>
  );
}
