import type { PaperSectionViewModel } from "@/features/paper-workspace/workspaceViewModels";
import type { SourceAnchor } from "@/modules/paper-analysis/types";

interface PaperNavigationProps {
  paperId: string;
  sections: PaperSectionViewModel[];
  activeSectionId: string | null;
  focusSource(source: SourceAnchor): void;
}

function sectionAnchor(paperId: string, section: PaperSectionViewModel): SourceAnchor | null {
  const block = section.blocks[0];
  if (block === undefined) return null;

  return {
    paperId,
    sectionId: section.id,
    blockId: block.id
  };
}

export function PaperNavigation({
  paperId,
  sections,
  activeSectionId,
  focusSource
}: PaperNavigationProps) {
  const focusSection = (section: PaperSectionViewModel | undefined) => {
    if (section === undefined) return;
    const source = sectionAnchor(paperId, section);
    if (source !== null) focusSource(source);
  };

  return (
    <nav className="paper-navigation" aria-label="Paper navigation">
      <p className="region-label">Contents</p>
      <ul className="paper-navigation-list">
        <li>
          <button type="button" onClick={() => focusSection(sections[0])}>
            Overview
          </button>
        </li>
        {sections.map((section) => (
          <li key={section.id}>
            <button
              type="button"
              aria-current={activeSectionId === section.id ? "location" : undefined}
              aria-label={`${section.title}, ${section.conceptCount} concepts, ${section.claimCount} claims`}
              onClick={() => focusSection(section)}
            >
              <span>{section.title}</span>
              <small>
                {section.conceptCount} concepts · {section.claimCount} claims
              </small>
            </button>
          </li>
        ))}
      </ul>
      <ul className="paper-navigation-list paper-navigation-future" aria-label="Document features">
        {[
          ["Figures", "Figure navigation is not available yet"],
          ["Formulas", "Formula navigation is not available yet"],
          ["References", "Reference navigation is not available yet"]
        ].map(([label, description]) => (
          <li key={label}>
            <button type="button" disabled aria-label={`${label}: ${description}`}>
              {label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
