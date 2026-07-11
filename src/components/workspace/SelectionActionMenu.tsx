import type { InquiryType } from "@/modules/inquiry/types";
import type { SourceAnchor } from "@/modules/paper-analysis/types";

export const selectionActions = [
  ["Explain term", "term"],
  ["Explain reasoning", "logic"],
  ["Why does this matter?", "application"],
  ["Ask about selection", "freeform"]
] as const;

interface SelectionActionMenuProps {
  source: SourceAnchor;
  startInquiry(input: {
    question: string;
    type: InquiryType;
    source: SourceAnchor;
  }): Promise<boolean>;
  onClose(): void;
}

export function SelectionActionMenu({ source, startInquiry, onClose }: SelectionActionMenuProps) {
  const chooseAction = (question: string, type: InquiryType) => {
    onClose();
    void startInquiry({ question, type, source });
  };

  return (
    <div className="selection-action-menu" role="toolbar" aria-label="Selection actions">
      {selectionActions.map(([label, type]) => (
        <button key={type} type="button" onClick={() => chooseAction(label, type)}>
          {label}
        </button>
      ))}
    </div>
  );
}
