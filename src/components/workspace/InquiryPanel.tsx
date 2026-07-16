"use client";

import { useEffect, useState, type FormEvent } from "react";
import type {
  PendingInquiryRequest,
  WorkspaceState
} from "@/features/paper-workspace/workspaceTypes";
import type { InquiryType, KnowledgeCandidate, LearningInquiry } from "@/modules/inquiry/types";
import type { PaperSectionViewModel } from "@/features/paper-workspace/workspaceViewModels";
import type { SourceAnchor } from "@/modules/paper-analysis/types";
import { InquiryTree } from "./InquiryTree";
import { SaveKnowledgeDialog } from "./SaveKnowledgeDialog";

interface InquiryPanelProps {
  inquiry: LearningInquiry;
  sections: PaperSectionViewModel[];
  closeInquiry: () => void;
  focusSource: (source: SourceAnchor) => void;
  submitFollowUp: (
    inquiryId: string,
    parentNodeId: string,
    question: string,
    type: InquiryType,
    source: SourceAnchor
  ) => Promise<boolean>;
  saveKnowledge: (candidate: Omit<KnowledgeCandidate, "id">) => void;
  status: WorkspaceState["status"];
  error: string | null;
  pendingInquiry: PendingInquiryRequest | null;
  retryInquiry: () => Promise<boolean>;
}

export function InquiryPanel({
  inquiry,
  sections,
  closeInquiry,
  focusSource,
  submitFollowUp,
  saveKnowledge,
  status,
  error,
  pendingInquiry,
  retryInquiry
}: InquiryPanelProps) {
  const [selectedParentId, setSelectedParentId] = useState(inquiry.tree.id);
  const [question, setQuestion] = useState("");
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const isAnswering = status === "answering";
  const sectionTitle =
    sections.find((section) => section.id === inquiry.source.sectionId)?.title ??
    inquiry.source.sectionId;

  useEffect(() => {
    setSelectedParentId(inquiry.tree.id);
    setQuestion("");
  }, [inquiry.id, inquiry.tree.id]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submittedQuestion = question.trim();
    if (submittedQuestion === "") return;
    const succeeded = await submitFollowUp(
      inquiry.id,
      selectedParentId,
      submittedQuestion,
      "freeform",
      inquiry.source
    );
    if (succeeded) setQuestion("");
  }

  async function handleRetry() {
    const failedRequest = pendingInquiry;
    const succeeded = await retryInquiry();
    if (
      succeeded &&
      failedRequest?.kind === "followUp" &&
      failedRequest.inquiryId === inquiry.id &&
      failedRequest.question === question.trim()
    ) {
      setQuestion("");
    }
  }

  return (
    <div className="inquiry-panel">
      <button type="button" className="back-button" onClick={closeInquiry}>
        Back to paper analysis
      </button>
      <p className="region-label">Inquiry</p>
      <div className="inquiry-source-summary">
        <p className="inquiry-source-section">{sectionTitle}</p>
        <q>{inquiry.source.selectedText ?? "Source passage"}</q>
      </div>

      {status === "error" && error !== null ? (
        <div role="alert" className="inquiry-error">
          <p>{error}</p>
          <button type="button" onClick={() => void handleRetry()}>
            Retry
          </button>
        </div>
      ) : null}

      <InquiryTree
        inquiryId={inquiry.id}
        root={inquiry.tree}
        selectedParentId={selectedParentId}
        selectParent={setSelectedParentId}
        focusSource={focusSource}
        submitFollowUp={submitFollowUp}
        disabled={isAnswering}
      />

      <form className="follow-up-composer" onSubmit={handleSubmit}>
        <label htmlFor="follow-up-question">Follow-up question</label>
        <textarea
          id="follow-up-question"
          value={question}
          disabled={isAnswering}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <button
          type="submit"
          className="primary-button"
          disabled={isAnswering || question.trim() === ""}
        >
          Submit follow-up
        </button>
      </form>

      <button
        type="button"
        className={inquiry.savedKnowledgeId ? "knowledge-saved-feedback" : undefined}
        aria-disabled={inquiry.savedKnowledgeId ? "true" : undefined}
        aria-live="polite"
        onClick={() => {
          if (!inquiry.savedKnowledgeId) setShowSaveDialog(true);
        }}
      >
        {inquiry.savedKnowledgeId ? "Saved to knowledge base" : "Save to knowledge base"}
      </button>

      {showSaveDialog ? (
        <SaveKnowledgeDialog
          inquiry={inquiry}
          onSave={saveKnowledge}
          onClose={() => setShowSaveDialog(false)}
        />
      ) : null}
    </div>
  );
}
