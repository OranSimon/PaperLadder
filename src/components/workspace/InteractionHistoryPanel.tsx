import type { KnowledgeCandidate, LearningInquiry } from "@/modules/inquiry/types";
import type { PaperSectionViewModel } from "@/features/paper-workspace/workspaceViewModels";

interface InteractionHistoryPanelProps {
  interactions: LearningInquiry[];
  knowledgeCandidates: KnowledgeCandidate[];
  sections: PaperSectionViewModel[];
  reopenInquiry: (inquiryId: string) => void;
}

export function InteractionHistoryPanel({
  interactions,
  knowledgeCandidates,
  sections,
  reopenInquiry
}: InteractionHistoryPanelProps) {
  if (interactions.length === 0) {
    return (
      <p className="placeholder-copy interaction-history-empty">
        Questions you ask while reading will be captured here with their paper context and follow-up
        paths.
      </p>
    );
  }

  const sectionTitles = new Map(sections.map((section) => [section.id, section.title]));
  const knowledgeTitles = new Map(
    knowledgeCandidates.map((candidate) => [candidate.id, candidate.title])
  );
  return (
    <ul className="interaction-history-list">
      {interactions.map((interaction) => (
        <li key={interaction.id}>
          <button
            type="button"
            className="interaction-history-entry"
            onClick={() => reopenInquiry(interaction.id)}
          >
            <span className="interaction-question">{interaction.originalQuestion}</span>
            <span className="interaction-section">
              {sectionTitles.get(interaction.source.sectionId) ?? interaction.source.sectionId}
            </span>
            <q>{interaction.source.selectedText ?? "Source passage"}</q>
            <span className="interaction-status">{interaction.resolution}</span>
            {interaction.savedKnowledgeId ? (
              <>
                <span className="interaction-knowledge-title">
                  {knowledgeTitles.get(interaction.savedKnowledgeId)}
                </span>
                <span className="analysis-badge">Saved</span>
              </>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}
