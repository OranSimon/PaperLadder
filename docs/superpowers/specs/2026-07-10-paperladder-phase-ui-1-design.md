# PaperLadder Phase UI-1 Design

## Context

PaperLadder Phase 0 currently presents paper ingestion as the start of a prerequisite-ladder workflow. The mounted page combines a text input, familiarity controls, a tutor explanation, and review cards in an equal-weight dashboard. That flow obscures the product's primary purpose: reading and understanding a research paper in context.

Phase UI-1 corrects the product hierarchy without replacing the working Phase 0 foundation. PaperLadder will first behave as a structured paper reader and automatic analysis workspace. An inquiry ladder will appear only after a user explicitly asks a question, explores an item, or confirms a follow-up. Useful inquiry results can be captured in memory as knowledge candidates.

The distinguishing workflow is:

```text
automatic paper analysis
+ original paper reading
+ source-grounded contextual inquiry
+ recursive inquiry paths
+ personalized knowledge capture
```

## Approved Approach

Use a client-side workspace controller backed by a reducer, pure state-transition functions, and replaceable domain providers.

The existing paper-ingestion and concept-extraction API flow remains the entry point. A domain-shaped `PaperAnalysisProvider` combines the ingested `PaperStructure` and extracted concepts into a broader `PaperAnalysis`. A separate `InquiryAnswerProvider` returns deterministic mock answers. Both providers are replaceable without changing the React workflow.

No new API routes are required for Phase UI-1. The deterministic providers run locally and preserve the current mock-first scope. Future implementations may move behind server use-cases or a Python worker without changing their domain contracts.

Arbitrary pasted text remains the document of record in the reader. The `Load sample paper` action supplies a curated transformer paper with rich mock analysis that exercises every workspace feature.

## Product States

### Import state

The initial screen contains only:

- PaperLadder branding.
- “Understand the paper. Capture how you learned it.”
- Supporting copy explaining that the paper is structured before learning paths are captured.
- A large research-text input.
- `Analyze paper` as the primary action.
- `Load sample paper` as the secondary action.
- Informational, disabled placeholders for PDF, arXiv, and DOI.

It does not show a ladder, tutor panel, review cards, or familiarity controls.

### Reading workspace

After analysis succeeds, the application switches to a desktop-first, continuous three-column workspace:

- Left navigation: 220–250 px.
- Center paper reader: flexible and visually primary.
- Right analysis sidebar: 380–440 px.
- Header: approximately 52–60 px.

The workspace has no marketing hero. At narrower desktop and tablet widths, the left navigation may collapse and the analysis sidebar may become a drawer, but Phase UI-1 does not target a complete mobile design.

## Domain Model

### Paper analysis

Add a `paper-analysis` module containing domain types, Zod schemas, a provider contract, and a deterministic mock provider.

`PaperAnalysis` represents more than concept extraction. It includes:

- A structured source document.
- Paper metadata.
- Research question.
- Core contributions.
- Method summary.
- Main findings.
- Limitations.
- Source-linked overview items.
- A hierarchical argument outline.
- A categorized concept index.
- Concept, claim, and evidence annotations.

`ConceptExtractionResult` or the concepts returned by the current extraction flow are inputs to this analysis, not substitutes for it.

The provider contract is conceptually:

```ts
interface PaperAnalysisProvider {
  analyze(input: {
    paper: PaperStructure;
    concepts: Concept[];
    originalText: string;
  }): Promise<PaperAnalysis>;
}
```

The exact input may be refined during implementation, but it must remain presentation-independent and preserve source identity.

### Structured document and source anchors

The analyzed document contains stable paper, section, and block IDs. A block represents a source-addressable paragraph or other future document unit. Stable IDs are deterministic for the duration and content of an analyzed paper, allowing navigation and inquiry state to survive React rendering changes.

`SourceAnchor` is a first-class domain value containing:

- Paper ID.
- Section ID.
- Block ID.
- Optional start and end offsets within the block.
- Quoted source text.
- Optional originating annotation or analysis-item ID.

DOM indexes and transient selection objects never become stored inquiry context. A text selection is converted to `SourceAnchor` immediately, then used for navigation, inquiry history, answer support, and knowledge capture.

### Inquiry and knowledge

Add an `inquiry` module containing domain types, Zod schemas, an answer-provider contract, and a deterministic mock provider.

Supported inquiry types are:

- term
- mechanism
- logic
- evidence
- formula
- comparison
- application
- critique
- association
- freeform

`LearningInquiry` retains the original question, inquiry type, structured source anchor, answer, root tree node, resolution state, and saved state. `InquiryNode` represents a concept or question in the recursive path; it is not a generic `Concept` alias.

The provider contract is conceptually:

```ts
interface InquiryAnswerProvider {
  answer(input: {
    question: string;
    type: InquiryType;
    source: SourceAnchor;
    analysis: PaperAnalysis;
    parentInquiryNodeId?: string;
  }): Promise<InquiryAnswer>;
}
```

An `InquiryAnswer` contains a structured answer, reasoning chain, involved concepts, supporting anchors, and suggested follow-ups. Suggested follow-ups do not enter the inquiry tree automatically.

`KnowledgeCandidate` stores a knowledge type, editable title, source context, question, reasoning chain, related concepts, and the inquiry ID that produced it. Phase UI-1 stores candidates only in reducer-managed memory.

## State Architecture

### Workspace controller

`usePaperWorkspace` is an orchestration layer, not a general-purpose state container. It is responsible for:

- Calling the existing ingestion and concept-extraction endpoints.
- Invoking the analysis and inquiry providers.
- Dispatching reducer actions.
- Exposing command functions and derived view models.
- Tracking asynchronous loading and recoverable errors.

It does not contain tree-mutation algorithms, source-anchor construction rules, or knowledge-capture logic.

### Reducer and pure transitions

Workspace state includes:

- Application mode: import or workspace.
- Current paper analysis.
- Active paper section.
- Active analysis tab.
- Annotation visibility.
- Selected analysis item.
- Selected source anchor.
- Current sidebar mode: analysis or inquiry.
- Inquiry records and recursive node trees.
- In-memory knowledge candidates.
- Request status and error state.

Pure transition functions cover:

- Selecting an analysis item and its source.
- Focusing an anchored paper location.
- Constructing a source anchor from a stable block selection.
- Creating an inquiry.
- Inserting a follow-up below the correct inquiry node.
- Recording interaction history.
- Capturing a knowledge candidate.

The reducer applies explicit actions using these functions. These transitions are independently unit tested.

## Data Flow

### Analysis

```text
user text
-> POST /api/papers
-> PaperStructure
-> POST /api/concepts/extract
-> extracted concepts
-> PaperAnalysisProvider.analyze
-> validated PaperAnalysis
-> workspace reducer
-> three-column reading workspace
```

If analysis fails, the import state remains available with a concise recoverable error. Partial provider output does not enter state because boundary output is validated.

### Navigation and annotations

```text
annotation or analysis item
-> select linked SourceAnchor
-> reducer updates active item and section
-> reader focuses stable block
-> sidebar selects matching analysis tab/item
```

Clicking an annotation never generates an explanation and never asks about familiarity.

### Inquiry

```text
explicit user action
-> create SourceAnchor
-> invoke InquiryAnswerProvider
-> validate answer
-> create LearningInquiry and root InquiryNode
-> show Inquiry panel without leaving reader
```

Follow-up nodes are inserted only when the user submits a follow-up, clicks `Explore`, or confirms a suggested follow-up. The selected parent node ID determines tree placement.

### Knowledge capture

```text
Save to knowledge base
-> edit lightweight candidate form
-> pure capture transition
-> in-memory KnowledgeCandidate
-> inquiry and interaction history show saved state
```

No persistence, knowledge-base page, scheduling, or review-card generation is added.

## Component Design

`src/app/page.tsx` becomes a thin composition root that renders the import or reading workspace from controller state.

Focused components under `src/components/workspace/` include:

- `ImportWorkspace`
- `WorkspaceHeader`
- `PaperNavigation`
- `PaperReader`
- `PaperSection`
- `AnnotationControls`
- `SelectionActionMenu`
- `AnalysisSidebar`
- `OverviewPanel`
- `ArgumentPanel`
- `ConceptIndexPanel`
- `InteractionHistoryPanel`
- `InquiryPanel`
- `InquiryTree`
- `SaveKnowledgeDialog`

Components receive typed view models and callbacks. They do not call providers, repositories, or LLMs; generate analysis; mutate inquiry trees; or persist knowledge.

### Left navigation

The navigation shows Overview, section outline entries with mock concept/claim counts, and placeholders for Figures, Formulas, and References. Clicking an item focuses a stable source section. The current section has an accessible active state.

### Center reader

The reader displays title, authors, year, metadata, structured sections, and restrained annotations. Concepts use a subtle underline, claims use a light background or side indicator, and evidence uses a small marker. Visibility controls independently toggle Concepts, Claims, and Evidence.

Annotations are keyboard-operable buttons or equivalent semantic controls. Text selection opens a contextual menu with `Explain term`, `Explain reasoning`, `Why does this matter?`, and `Ask about selection`.

### Right analysis sidebar

The default mode contains accessible tabs for Overview, Arguments, Concepts, and Interactions.

- Overview shows research question, contribution, method, findings, and limitations with `View in paper`.
- Arguments uses an expandable nested outline for problem, premise, claim, evidence, inference, conclusion, and limitation nodes. Nodes support source navigation and explicit inquiry actions.
- Concepts groups extracted concepts into core, methods, mathematical, and experiments/metrics categories. Each item supports source navigation and `Explore`.
- Interactions starts with the specified empty state and later lists contextual inquiries, resolution state, and saved state.

An explicit inquiry action replaces the tab body with an Inquiry panel. The reader remains mounted and visible. The panel shows source context, inquiry type, question, structured answer, reasoning chain, involved concepts, supporting anchors, suggested follow-ups, the recursive tree, follow-up input, and knowledge capture.

## Visual and Accessibility Design

The application keeps the Phase 0 warm neutral palette and restrained teal accent, but replaces equal-weight dashboard cards with continuous workspace surfaces. The paper reader uses white or near-white paper, dark academic typography, subtle borders, compact spacing, and 8–10 px radii where containers need separation.

The reader remains the dominant visual area. Annotations are intentionally quiet and become more prominent only on hover, focus, or selection.

Accessibility requirements include:

- Semantic buttons and landmarks.
- Correct tab roles, labels, selected state, and keyboard behavior.
- Visible keyboard focus.
- Sufficient contrast.
- Keyboard-operable annotations, trees, toggles, and inquiry actions.
- Dialog labeling and focus behavior for knowledge capture.

## Proposed File Changes

Add:

```text
src/modules/paper-analysis/types.ts
src/modules/paper-analysis/schemas.ts
src/modules/paper-analysis/service.ts
src/modules/paper-analysis/mockPaperAnalysisProvider.ts
src/modules/paper-analysis/__tests__/mockPaperAnalysisProvider.test.ts

src/modules/inquiry/types.ts
src/modules/inquiry/schemas.ts
src/modules/inquiry/service.ts
src/modules/inquiry/mockInquiryAnswerProvider.ts
src/modules/inquiry/__tests__/mockInquiryAnswerProvider.test.ts

src/features/paper-workspace/workspaceTypes.ts
src/features/paper-workspace/workspaceReducer.ts
src/features/paper-workspace/workspaceTransitions.ts
src/features/paper-workspace/workspaceViewModels.ts
src/features/paper-workspace/workspaceDependencies.ts
src/features/paper-workspace/usePaperWorkspace.ts
src/features/paper-workspace/__tests__/workspaceReducer.test.ts
src/features/paper-workspace/__tests__/workspaceTransitions.test.ts

src/components/workspace/ImportWorkspace.tsx
src/components/workspace/WorkspaceHeader.tsx
src/components/workspace/PaperNavigation.tsx
src/components/workspace/PaperReader.tsx
src/components/workspace/PaperSection.tsx
src/components/workspace/AnnotationControls.tsx
src/components/workspace/SelectionActionMenu.tsx
src/components/workspace/AnalysisSidebar.tsx
src/components/workspace/OverviewPanel.tsx
src/components/workspace/ArgumentPanel.tsx
src/components/workspace/ConceptIndexPanel.tsx
src/components/workspace/InteractionHistoryPanel.tsx
src/components/workspace/InquiryPanel.tsx
src/components/workspace/InquiryTree.tsx
src/components/workspace/SaveKnowledgeDialog.tsx
```

Modify:

```text
src/app/page.tsx
src/app/page.test.tsx
src/app/globals.css
src/app/layout.tsx
README.md
docs/ARCHITECTURE.md
docs/ARCHITECTURE_RULES.md
```

The final implementation may combine very small presentational components when separation would add ceremony without an independent responsibility. Domain and state boundaries will not be collapsed.

Remove as superseded UI:

```text
src/components/PaperInput.tsx
src/components/ConceptList.tsx
src/components/ConceptCard.tsx
src/components/TutorPanel.tsx
src/components/ReviewPreview.tsx
```

These components encode the old familiarity-first dashboard. Their removal does not remove or rewrite the corresponding Phase 0 services.

## Retained Phase 0 Boundaries

The following remain intact unless a narrow type-level compatibility change is required:

- Paper ingestion module and API route.
- Paper structure module.
- Concept extraction module and API route.
- Concept graph service and in-memory repository.
- Processing jobs service and in-memory repository.
- Tutor agent service and mock provider.
- Review system service and mock generator.
- User knowledge service and in-memory repository.
- LLM abstraction and mock provider.
- Existing server use-cases and repository wiring.

The mounted application no longer imports the familiarity-update, tutor-explanation, or review-card UI workflows. Those domain capabilities remain available for later product areas.

## Testing Strategy

Focused tests must cover:

1. Analysis-to-workspace transition after successful ingestion, extraction, and analysis.
2. Annotation selection updating the matching analysis item, tab, source anchor, and focused section.
3. Source-anchor construction with stable paper, section, block, offsets, and quote.
4. Inquiry creation from a concept, selected text, and argument node.
5. Recursive follow-up insertion beneath the explicitly selected parent.
6. Interaction-history creation and resolution display.
7. In-memory knowledge capture and saved-state indication.
8. Provider output validation and deterministic stable source IDs.
9. Default absence of a prerequisite ladder, familiarity controls, tutor prompt, and review cards.
10. Accessible tab, annotation, tree, and dialog interactions where practical in component tests.

All existing domain tests remain and must pass. Completion requires formatting, lint, TypeScript typecheck, the full test suite, and a production build when feasible.

## Error Handling

- Empty or invalid research text is rejected in the import state with a useful message.
- Network or schema failures leave the user in a recoverable import state.
- Analysis and inquiry provider output is validated before entering reducer state.
- An inquiry-answer failure retains the source selection and question so the user can retry or return to analysis.
- Missing source targets degrade to the containing section rather than breaking navigation.

## Explicit Non-Goals

Phase UI-1 does not add:

- Real PDF parsing or upload processing.
- arXiv or DOI fetching.
- A real LLM integration.
- A Python worker.
- Authentication.
- PostgreSQL or durable persistence.
- A complete knowledge-base page.
- Review scheduling or spaced repetition.
- A canvas-based argument graph.
- A complete mobile experience.
- New API routes without a demonstrated architectural need.

## Acceptance Criteria

Phase UI-1 is complete when:

1. The initial screen focuses only on importing and analyzing a paper.
2. `Analyze paper` replaces `Build ladder`.
3. Analysis opens a three-column reading workspace.
4. The original paper is the primary visual area.
5. Overview, arguments, and concepts exist before any inquiry.
6. The product never proactively asks whether the user knows a concept.
7. No prerequisite ladder is visible by default.
8. An inquiry can start from a concept, selection, or argument.
9. Every inquiry retains structured paper context.
10. Explicit follow-ups form a recursive inquiry tree.
11. Interactions appear in the Interactions tab.
12. Inquiry results can be saved as in-memory knowledge candidates.
13. Review cards are absent from the main page.
14. Existing retained domain tests pass.
15. Formatting, lint, typecheck, tests, and build pass.
