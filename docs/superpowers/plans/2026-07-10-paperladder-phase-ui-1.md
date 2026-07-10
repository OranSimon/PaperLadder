# PaperLadder Phase UI-1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Phase 0 familiarity-first dashboard with a document-first research reading workspace that provides automatic analysis, source-grounded inquiries, recursive follow-ups, interaction history, and in-memory knowledge capture.

**Architecture:** Keep the current ingestion and concept-extraction API flow. Add presentation-independent `paper-analysis` and `inquiry` provider boundaries with deterministic mocks, then orchestrate them through a reducer-backed workspace feature whose state changes live in pure transition functions. React components consume typed view models and callbacks; they never call providers or mutate inquiry trees directly.

**Tech Stack:** Next.js 15 App Router, React 19, strict TypeScript, Zod 3, Vitest 3, Testing Library, CSS.

## Global Constraints

- Preserve arbitrary pasted text as the document of record; use the bundled sample for the richest mock analysis.
- Do not add real PDF parsing, arXiv/DOI fetching, an LLM, authentication, PostgreSQL, a Python worker, durable persistence, review scheduling, or a complete mobile design.
- Do not add API routes unless an existing boundary cannot support the implementation; this plan adds none.
- React components must not call providers or repositories, generate analysis, construct inquiry trees, or persist knowledge.
- `usePaperWorkspace` orchestrates I/O and dispatch only; reducer logic and state transitions remain pure.
- Every stored source location uses a structured `SourceAnchor` with stable paper, section, and block IDs.
- Inquiry-tree children appear only after explicit user submission, `Explore`, or confirmation of a suggested follow-up.
- Keep Phase 0 tutor, review, user-knowledge, concept-graph, ingestion, extraction, processing-job, and LLM services.
- Preserve the user's existing uncommitted `next-env.d.ts` change.
- Run targeted tests after each task and formatting, lint, typecheck, full tests, and build before completion.

## File Structure

```text
src/modules/paper-analysis/
  types.ts                         # Automatic analysis and source-anchor domain model
  schemas.ts                       # Runtime validation for provider output
  service.ts                       # PaperAnalysisProvider interface
  mockPaperAnalysisProvider.ts     # Deterministic mock analysis and stable IDs
  __tests__/mockPaperAnalysisProvider.test.ts

src/modules/inquiry/
  types.ts                         # Inquiry, answer, recursive node, and knowledge types
  schemas.ts                       # Runtime validation for inquiry provider output
  service.ts                       # InquiryAnswerProvider interface
  mockInquiryAnswerProvider.ts     # Deterministic contextual answers
  __tests__/mockInquiryAnswerProvider.test.ts

src/features/paper-workspace/
  workspaceTypes.ts                # Workspace state, actions, and command inputs
  workspaceTransitions.ts          # Pure selection, anchoring, tree, and capture functions
  workspaceReducer.ts              # Reducer using explicit transitions
  workspaceViewModels.ts           # Derived interaction and navigation data
  workspaceDependencies.ts         # Default provider wiring and response schemas
  usePaperWorkspace.ts             # Async orchestration and reducer dispatch
  __tests__/workspaceTransitions.test.ts
  __tests__/workspaceReducer.test.ts
  __tests__/usePaperWorkspace.test.tsx

src/components/workspace/
  ImportWorkspace.tsx              # Import-only state
  WorkspaceHeader.tsx              # Compact application header
  PaperNavigation.tsx              # Section outline and document placeholders
  AnnotationControls.tsx           # Annotation visibility toggles
  PaperSection.tsx                 # Source blocks and annotations
  SelectionActionMenu.tsx          # Contextual selection inquiry actions
  PaperReader.tsx                  # Primary document surface and selection conversion
  OverviewPanel.tsx                # Source-linked automatic overview
  ArgumentPanel.tsx                # Expandable argument outline
  ConceptIndexPanel.tsx            # Categorized concept index
  InteractionHistoryPanel.tsx      # Inquiry history and empty state
  InquiryTree.tsx                  # Recursive explicit inquiry path
  SaveKnowledgeDialog.tsx          # Editable in-memory knowledge capture
  InquiryPanel.tsx                 # Context, answer, follow-ups, and save action
  AnalysisSidebar.tsx              # Analysis tabs and inquiry mode
  ReadingWorkspace.tsx             # Three-column composition
```

---

### Task 1: Add the paper-analysis domain and deterministic provider

**Files:**

- Create: `src/modules/paper-analysis/types.ts`
- Create: `src/modules/paper-analysis/schemas.ts`
- Create: `src/modules/paper-analysis/service.ts`
- Create: `src/modules/paper-analysis/mockPaperAnalysisProvider.ts`
- Test: `src/modules/paper-analysis/__tests__/mockPaperAnalysisProvider.test.ts`

**Interfaces:**

- Consumes: `PaperStructure` from `src/modules/paper-structure/types.ts` and `Concept` from `src/modules/concept-extraction/types.ts`.
- Produces: `PaperAnalysisProvider.analyze(input: PaperAnalysisInput): Promise<PaperAnalysis>`, `SourceAnchor`, and stable document/section/block IDs used by every later task.

- [ ] **Step 1: Write the failing provider tests**

Create tests that prove arbitrary input is preserved, IDs are deterministic, concepts are only one analysis input, and every analysis item is source-linked:

```ts
import { describe, expect, it } from "vitest";
import { MockPaperAnalysisProvider } from "../mockPaperAnalysisProvider";
import type { PaperStructure } from "@/modules/paper-structure/types";

const paper: PaperStructure = {
  id: "paper_1",
  title: "Untitled Research Paper",
  abstract: "Attention removes recurrence.",
  sections: [
    {
      id: "section_1",
      title: "Abstract",
      paragraphs: ["Attention removes recurrence.", "This improves parallelization."],
      sourceSpan: {
        sectionId: "section_1",
        paragraphIndex: 0,
        startOffset: 0,
        endOffset: 59
      }
    }
  ],
  createdAt: "2026-01-01T00:00:00.000Z"
};

describe("MockPaperAnalysisProvider", () => {
  it("preserves source text and produces deterministic source identities", async () => {
    const provider = new MockPaperAnalysisProvider();
    const first = await provider.analyze({
      paper,
      concepts: [],
      originalText: "Attention removes recurrence."
    });
    const second = await provider.analyze({
      paper,
      concepts: [],
      originalText: "Attention removes recurrence."
    });

    expect(first.document.sections[0].blocks.map((block) => block.text)).toEqual([
      "Attention removes recurrence.",
      "This improves parallelization."
    ]);
    expect(second.document.sections[0].blocks.map((block) => block.id)).toEqual(
      first.document.sections[0].blocks.map((block) => block.id)
    );
  });

  it("returns source-linked overview, arguments, concepts, and annotations", async () => {
    const analysis = await new MockPaperAnalysisProvider().analyze({
      paper,
      originalText: "Attention removes recurrence.",
      concepts: [
        {
          id: "concept_1",
          name: "Attention",
          description: "A mock extracted concept.",
          sourceSpans: [{ sectionId: "section_1", paragraphIndex: 0, startOffset: 0, endOffset: 9 }]
        }
      ]
    });

    expect(analysis.overview.researchQuestion.source.blockId).toBeTruthy();
    expect(analysis.arguments[0].source.paperId).toBe("paper_1");
    expect(analysis.concepts.some((item) => item.name === "Attention")).toBe(true);
    expect(analysis.annotations.map((item) => item.type)).toEqual(
      expect.arrayContaining(["concept", "claim", "evidence"])
    );
  });
});
```

- [ ] **Step 2: Run the tests and verify the missing-module failure**

Run: `npm test -- src/modules/paper-analysis/__tests__/mockPaperAnalysisProvider.test.ts`

Expected: FAIL because `mockPaperAnalysisProvider.ts` does not exist.

- [ ] **Step 3: Define the domain types and schemas**

Implement these exact core types in `types.ts`, with matching Zod schemas in `schemas.ts`:

```ts
export type AnnotationType = "concept" | "claim" | "evidence";
export type ArgumentNodeType =
  "research_problem" | "premise" | "claim" | "evidence" | "inference" | "conclusion" | "limitation";
export type ConceptCategory = "core" | "methods" | "mathematical" | "experiments_metrics";
export type ConceptImportance = "high" | "medium" | "supporting";

export interface SourceAnchor {
  paperId: string;
  sectionId: string;
  blockId: string;
  startOffset?: number;
  endOffset?: number;
  quote: string;
  originId?: string;
}

export interface PaperBlock {
  id: string;
  kind: "paragraph";
  text: string;
}

export interface AnalyzedPaperSection {
  id: string;
  title: string;
  blocks: PaperBlock[];
  conceptCount: number;
  claimCount: number;
}

export interface AnalysisItem {
  id: string;
  label: string;
  summary: string;
  source: SourceAnchor;
}

export interface ArgumentNode {
  id: string;
  type: ArgumentNodeType;
  title: string;
  summary: string;
  source: SourceAnchor;
  relation?: string;
  children: ArgumentNode[];
}

export interface PaperConceptMention {
  id: string;
  conceptId?: string;
  name: string;
  description: string;
  category: ConceptCategory;
  importance: ConceptImportance;
  source: SourceAnchor;
}

export interface PaperAnnotation {
  id: string;
  type: AnnotationType;
  label: string;
  source: SourceAnchor;
  analysisItemId?: string;
}

export interface PaperAnalysis {
  id: string;
  paperId: string;
  document: {
    id: string;
    title: string;
    authors: string[];
    year: number;
    venue: string;
    sections: AnalyzedPaperSection[];
  };
  overview: {
    researchQuestion: AnalysisItem;
    contributions: AnalysisItem[];
    method: AnalysisItem;
    findings: AnalysisItem[];
    limitations: AnalysisItem[];
  };
  arguments: ArgumentNode[];
  concepts: PaperConceptMention[];
  annotations: PaperAnnotation[];
}

export interface PaperAnalysisInput {
  paper: PaperStructure;
  concepts: Concept[];
  originalText: string;
}
```

Use recursive `z.lazy` for `ArgumentNode`; validate every provider result with `paperAnalysisSchema.parse(...)`.

- [ ] **Step 4: Implement the provider contract and deterministic mock**

In `service.ts`:

```ts
export interface PaperAnalysisProvider {
  analyze(input: PaperAnalysisInput): Promise<PaperAnalysis>;
}
```

In the mock provider, create block IDs with a pure content-derived helper:

```ts
function stablePart(value: string): string {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function blockId(sectionId: string, index: number, text: string): string {
  return `block_${stablePart(`${sectionId}:${index}:${text}`)}`;
}
```

Map every paper paragraph to a stable block. Convert concept source spans to anchors using the matching section and paragraph block. Add a small deterministic set of claim and evidence annotations anchored to available blocks. For the sample transformer text, return polished metadata and analysis copy; otherwise return concise neutral mock summaries derived from section titles and first sentences. Never replace or rewrite the source blocks.

- [ ] **Step 5: Run provider tests and the retained extraction tests**

Run:

```bash
npm test -- src/modules/paper-analysis/__tests__/mockPaperAnalysisProvider.test.ts src/modules/concept-extraction/__tests__/conceptExtraction.test.ts src/modules/paper-ingestion/__tests__/paperIngestion.test.ts
```

Expected: all selected tests PASS.

- [ ] **Step 6: Commit the paper-analysis boundary**

```bash
git add src/modules/paper-analysis
git commit -m "feat: add paper analysis provider boundary"
```

---

### Task 2: Add the inquiry domain and deterministic answer provider

**Files:**

- Create: `src/modules/inquiry/types.ts`
- Create: `src/modules/inquiry/schemas.ts`
- Create: `src/modules/inquiry/service.ts`
- Create: `src/modules/inquiry/mockInquiryAnswerProvider.ts`
- Test: `src/modules/inquiry/__tests__/mockInquiryAnswerProvider.test.ts`

**Interfaces:**

- Consumes: `PaperAnalysis` and `SourceAnchor` from Task 1.
- Produces: `InquiryAnswerProvider.answer(input: InquiryAnswerInput): Promise<InquiryAnswer>`, plus `LearningInquiry`, `InquiryNode`, and `KnowledgeCandidate` for Tasks 3–8.

- [ ] **Step 1: Write the failing inquiry-provider test**

```ts
import { describe, expect, it } from "vitest";
import { MockInquiryAnswerProvider } from "../mockInquiryAnswerProvider";
import type { InquiryAnswerInput } from "../types";

describe("MockInquiryAnswerProvider", () => {
  it("answers with the supplied source context and non-inserting suggestions", async () => {
    const input = {
      question: "Why does removing recurrence improve parallelization?",
      type: "logic",
      source: {
        paperId: "paper_1",
        sectionId: "section_1",
        blockId: "block_1",
        quote: "The model removes recurrence."
      },
      analysis: { paperId: "paper_1" }
    } as InquiryAnswerInput;

    const answer = await new MockInquiryAnswerProvider().answer(input);

    expect(answer.source).toEqual(input.source);
    expect(answer.reasoningChain.length).toBeGreaterThan(1);
    expect(answer.supportingSources[0].blockId).toBe("block_1");
    expect(answer.suggestedFollowUps.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run the test and verify the missing-module failure**

Run: `npm test -- src/modules/inquiry/__tests__/mockInquiryAnswerProvider.test.ts`

Expected: FAIL because the inquiry module does not exist.

- [ ] **Step 3: Define inquiry types and validation**

Implement these types and matching schemas:

```ts
export type InquiryType =
  | "term"
  | "mechanism"
  | "logic"
  | "evidence"
  | "formula"
  | "comparison"
  | "application"
  | "critique"
  | "association"
  | "freeform";

export interface SuggestedFollowUp {
  id: string;
  question: string;
  type: InquiryType;
}

export interface InquiryAnswer {
  summary: string;
  reasoningChain: string[];
  involvedConcepts: string[];
  supportingSources: SourceAnchor[];
  suggestedFollowUps: SuggestedFollowUp[];
  source: SourceAnchor;
}

export interface InquiryAnswerInput {
  question: string;
  type: InquiryType;
  source: SourceAnchor;
  analysis: PaperAnalysis;
  parentInquiryNodeId?: string;
}

export interface InquiryNode {
  id: string;
  question: string;
  type: InquiryType;
  answer: InquiryAnswer;
  source: SourceAnchor;
  children: InquiryNode[];
}

export interface LearningInquiry {
  id: string;
  originalQuestion: string;
  type: InquiryType;
  source: SourceAnchor;
  answer: InquiryAnswer;
  tree: InquiryNode;
  resolution: "resolved" | "open";
  savedKnowledgeId?: string;
}

export type KnowledgeType =
  | "concept_note"
  | "paper_specific_insight"
  | "open_question"
  | "comparison"
  | "personal_application";

export interface KnowledgeCandidate {
  id: string;
  inquiryId: string;
  type: KnowledgeType;
  title: string;
  source: SourceAnchor;
  question: string;
  reasoningChain: string[];
  relatedConcepts: string[];
}
```

Use `z.lazy` for recursive inquiry nodes and parse provider output through `inquiryAnswerSchema`.

- [ ] **Step 4: Implement the replaceable inquiry provider**

In `service.ts`:

```ts
export interface InquiryAnswerProvider {
  answer(input: InquiryAnswerInput): Promise<InquiryAnswer>;
}
```

The deterministic mock chooses structured copy by inquiry type, always carries `input.source`, and creates suggestion IDs from question text. It does not create `InquiryNode` children; suggestions are plain values until the controller receives an explicit user action.

- [ ] **Step 5: Run the inquiry tests**

Run: `npm test -- src/modules/inquiry/__tests__/mockInquiryAnswerProvider.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit the inquiry boundary**

```bash
git add src/modules/inquiry
git commit -m "feat: add contextual inquiry provider boundary"
```

---

### Task 3: Implement pure workspace transitions and reducer

**Files:**

- Create: `src/features/paper-workspace/workspaceTypes.ts`
- Create: `src/features/paper-workspace/workspaceTransitions.ts`
- Create: `src/features/paper-workspace/workspaceReducer.ts`
- Test: `src/features/paper-workspace/__tests__/workspaceTransitions.test.ts`
- Test: `src/features/paper-workspace/__tests__/workspaceReducer.test.ts`

**Interfaces:**

- Consumes: `PaperAnalysis`, `SourceAnchor`, `LearningInquiry`, `InquiryNode`, and `KnowledgeCandidate`.
- Produces: `WorkspaceState`, `WorkspaceAction`, `initialWorkspaceState`, `workspaceReducer`, `createSourceAnchor`, `createInquiryRecord`, `insertInquiryFollowUp`, and `captureKnowledge`.

- [ ] **Step 1: Write failing source-anchor and inquiry-transition tests**

Test exact stable context, child placement, history creation, and knowledge linking:

```ts
it("creates a structured anchor from a stable block selection", () => {
  expect(
    createSourceAnchor({
      paperId: "paper_1",
      sectionId: "section_1",
      blockId: "block_1",
      blockText: "Attention removes recurrence.",
      startOffset: 0,
      endOffset: 9
    })
  ).toEqual({
    paperId: "paper_1",
    sectionId: "section_1",
    blockId: "block_1",
    startOffset: 0,
    endOffset: 9,
    quote: "Attention"
  });
});

it("inserts an explicit follow-up under the selected recursive node", () => {
  const updated = insertInquiryFollowUp([rootInquiry], "inquiry_1", "node_child", followUpNode);
  expect(updated[0].tree.children[0].children[0].id).toBe("node_follow_up");
});

it("captures knowledge and marks its inquiry saved", () => {
  const updated = captureKnowledge(stateWithInquiry, candidate);
  expect(updated.knowledgeCandidates).toEqual([candidate]);
  expect(updated.inquiries[0].savedKnowledgeId).toBe(candidate.id);
});
```

- [ ] **Step 2: Run transition tests and verify failure**

Run: `npm test -- src/features/paper-workspace/__tests__/workspaceTransitions.test.ts`

Expected: FAIL because workspace transition files do not exist.

- [ ] **Step 3: Define workspace state and actions**

Use this state shape:

```ts
export type AnalysisTab = "overview" | "arguments" | "concepts" | "interactions";
export type SidebarMode = "analysis" | "inquiry";

export interface WorkspaceState {
  mode: "import" | "workspace";
  status: "idle" | "analyzing" | "answering" | "ready" | "error";
  paperText: string;
  analysis: PaperAnalysis | null;
  activeSectionId: string | null;
  activeTab: AnalysisTab;
  annotationVisibility: Record<AnnotationType, boolean>;
  selectedAnalysisItemId: string | null;
  selectedSourceAnchor: SourceAnchor | null;
  sidebarMode: SidebarMode;
  activeInquiryId: string | null;
  inquiries: LearningInquiry[];
  knowledgeCandidates: KnowledgeCandidate[];
  error: string | null;
}
```

Define the action union exactly so later components and hook commands share one vocabulary:

```ts
export type WorkspaceAction =
  | { type: "paperTextChanged"; value: string }
  | { type: "analysisStarted" }
  | { type: "analysisSucceeded"; analysis: PaperAnalysis }
  | { type: "analysisFailed"; message: string }
  | { type: "tabSelected"; tab: AnalysisTab }
  | { type: "annotationToggled"; annotationType: AnnotationType }
  | {
      type: "analysisItemSelected";
      itemId: string;
      tab: AnalysisTab;
      source: SourceAnchor;
    }
  | { type: "sourceFocused"; source: SourceAnchor }
  | { type: "inquiryStarted"; source: SourceAnchor }
  | { type: "inquiryOpened"; inquiry: LearningInquiry }
  | { type: "inquiryFailed"; message: string }
  | {
      type: "followUpAdded";
      inquiryId: string;
      parentNodeId: string;
      node: InquiryNode;
    }
  | { type: "inquiryClosed" }
  | { type: "inquiryReopened"; inquiryId: string }
  | { type: "knowledgeSaved"; candidate: KnowledgeCandidate };
```

Keep request identifiers in hook-local closures; the reducer receives completed domain values.

- [ ] **Step 4: Implement pure transitions**

Implement these signatures:

```ts
export interface SourceSelectionInput {
  paperId: string;
  sectionId: string;
  blockId: string;
  blockText: string;
  startOffset: number;
  endOffset: number;
  originId?: string;
}

export function createSourceAnchor(input: SourceSelectionInput): SourceAnchor;

export function createInquiryRecord(input: {
  inquiryId: string;
  nodeId: string;
  question: string;
  type: InquiryType;
  source: SourceAnchor;
  answer: InquiryAnswer;
}): LearningInquiry;

export function insertInquiryFollowUp(
  inquiries: LearningInquiry[],
  inquiryId: string,
  parentNodeId: string,
  node: InquiryNode
): LearningInquiry[];

export function captureKnowledge(
  state: WorkspaceState,
  candidate: KnowledgeCandidate
): WorkspaceState;
```

`createSourceAnchor` validates offset ordering and slices the quote. `selectAnalysisSource` updates the source, active section, item, tab, and analysis mode. `createInquiryRecord` creates only the root node. `insertInquiryFollowUp` recursively returns new nodes without mutation and leaves state unchanged when the parent is absent. `captureKnowledge` appends one candidate and links it to the matching inquiry.

- [ ] **Step 5: Write and run reducer tests**

Add a reducer test that dispatches `analysisSucceeded`, then `analysisItemSelected`, and expects workspace mode, active section, tab, item, and anchor to update. Add tests that `inquiryOpened` records history and `knowledgeSaved` marks the inquiry.

Run:

```bash
npm test -- src/features/paper-workspace/__tests__/workspaceTransitions.test.ts src/features/paper-workspace/__tests__/workspaceReducer.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit the reducer foundation**

```bash
git add src/features/paper-workspace/workspaceTypes.ts src/features/paper-workspace/workspaceTransitions.ts src/features/paper-workspace/workspaceReducer.ts src/features/paper-workspace/__tests__
git commit -m "feat: add paper workspace state transitions"
```

---

### Task 4: Add dependency wiring, view models, and the orchestration hook

**Files:**

- Create: `src/features/paper-workspace/workspaceDependencies.ts`
- Create: `src/features/paper-workspace/workspaceViewModels.ts`
- Create: `src/features/paper-workspace/usePaperWorkspace.ts`
- Test: `src/features/paper-workspace/__tests__/usePaperWorkspace.test.tsx`

**Interfaces:**

- Consumes: existing `/api/papers` and `/api/concepts/extract`, providers from Tasks 1–2, and reducer from Task 3.
- Produces: `UsePaperWorkspaceResult`, including state and commands `setPaperText`, `loadSamplePaper`, `analyzePaper`, `selectAnalysisItem`, `focusSource`, `startInquiry`, `submitFollowUp`, `closeInquiry`, `toggleAnnotation`, `selectTab`, and `saveKnowledge`.

- [ ] **Step 1: Write the failing analysis-to-workspace hook test**

Use Testing Library `renderHook`, inject fake providers, and mock only the two existing endpoints:

```ts
it("moves from import to workspace after ingestion, extraction, and analysis", async () => {
  vi.stubGlobal("fetch", fetchMockForPaperAndConcepts);
  const { result } = renderHook(() => usePaperWorkspace(testDependencies));

  act(() => result.current.setPaperText("Paper source text"));
  await act(async () => result.current.analyzePaper());

  expect(result.current.state.mode).toBe("workspace");
  expect(result.current.state.analysis).toEqual(testAnalysis);
  expect(testDependencies.paperAnalysisProvider.analyze).toHaveBeenCalledWith(
    expect.objectContaining({ originalText: "Paper source text" })
  );
});
```

Add a second test that starts an inquiry, submits a follow-up under the root node, and verifies two provider calls and a nested child. Add an error test proving failed analysis leaves `mode: "import"` with recoverable text.

- [ ] **Step 2: Run the hook test and verify failure**

Run: `npm test -- src/features/paper-workspace/__tests__/usePaperWorkspace.test.tsx`

Expected: FAIL because the hook does not exist.

- [ ] **Step 3: Wire default dependencies and schemas**

Export:

```ts
export interface WorkspaceDependencies {
  paperAnalysisProvider: PaperAnalysisProvider;
  inquiryAnswerProvider: InquiryAnswerProvider;
  makeId(prefix: string): string;
}

export const defaultWorkspaceDependencies: WorkspaceDependencies = {
  paperAnalysisProvider: new MockPaperAnalysisProvider(),
  inquiryAnswerProvider: new MockInquiryAnswerProvider(),
  makeId
};
```

Define Zod response schemas for the existing paper and concept endpoints in this file, reusing current module schemas. Do not import tutor, familiarity, or review schemas.

Export the sample text from this file as `samplePaperText`. It must contain titled Abstract, Introduction, Method, Experiments, and Limitations sections and the terms attention, recurrence, parallelization, self-attention, and computational bottleneck so the deterministic providers can demonstrate every panel.

- [ ] **Step 4: Implement the hook as orchestration only**

Use this public contract:

```ts
export interface StartInquiryInput {
  question: string;
  type: InquiryType;
  source: SourceAnchor;
}

export interface UsePaperWorkspaceResult {
  state: WorkspaceState;
  activeInquiry: LearningInquiry | null;
  setPaperText(value: string): void;
  loadSamplePaper(): void;
  analyzePaper(): Promise<void>;
  selectAnalysisItem(itemId: string, tab: AnalysisTab, source: SourceAnchor): void;
  focusSource(source: SourceAnchor): void;
  startInquiry(input: StartInquiryInput): Promise<void>;
  submitFollowUp(
    inquiryId: string,
    parentNodeId: string,
    question: string,
    type: InquiryType,
    source: SourceAnchor
  ): Promise<void>;
  reopenInquiry(inquiryId: string): void;
  closeInquiry(): void;
  toggleAnnotation(type: AnnotationType): void;
  selectTab(tab: AnalysisTab): void;
  saveKnowledge(input: Omit<KnowledgeCandidate, "id">): void;
}
```

Use `useReducer(workspaceReducer, initialWorkspaceState)`. Each async command follows this pattern:

```ts
const analyzePaper = useCallback(async () => {
  dispatch({ type: "analysisStarted" });
  try {
    const paper = await ingestPaper(state.paperText);
    const concepts = await extractConcepts(paper);
    const analysis = await dependencies.paperAnalysisProvider.analyze({
      paper,
      concepts: concepts.map((item) => item.concept),
      originalText: state.paperText
    });
    dispatch({ type: "analysisSucceeded", analysis });
  } catch (error) {
    dispatch({ type: "analysisFailed", message: toErrorMessage(error) });
  }
}, [dependencies, state.paperText]);
```

`startInquiry` and `submitFollowUp` invoke the inquiry provider, construct completed domain records with dependency-provided IDs, and dispatch them. They do not recursively edit nodes themselves.

Implement error conversion locally and keep user-facing messages stable for tests:

```ts
function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to complete the request.";
}
```

- [ ] **Step 5: Add simple derived view models**

`workspaceViewModels.ts` exports pure selectors for the active inquiry, visible annotations, current section, interaction history, and whether an inquiry is saved. Do not duplicate source or tree state.

- [ ] **Step 6: Run hook and reducer tests**

Run:

```bash
npm test -- src/features/paper-workspace/__tests__
```

Expected: all workspace feature tests PASS.

- [ ] **Step 7: Commit the workspace controller**

```bash
git add src/features/paper-workspace
git commit -m "feat: orchestrate paper reading workspace"
```

---

### Task 5: Replace the dashboard with import and three-column workspace shells

**Files:**

- Create: `src/components/workspace/ImportWorkspace.tsx`
- Create: `src/components/workspace/WorkspaceHeader.tsx`
- Create: `src/components/workspace/ReadingWorkspace.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/page.test.tsx`
- Modify: `src/app/globals.css`
- Modify: `src/app/layout.tsx`

**Interfaces:**

- Consumes: `UsePaperWorkspaceResult` from Task 4.
- Produces: initial import UI, application header, and responsive workspace regions into which Tasks 6–8 render content.

- [ ] **Step 1: Replace page tests with failing product-state tests**

Test that the initial page has `Analyze paper`, `Load sample paper`, product copy, and disabled PDF/arXiv/DOI placeholders; assert that `Build ladder`, familiarity text, tutor content, and review cards are absent. Mock the two retained endpoints and assert that successful analysis renders landmarks named `Paper navigation`, `Paper reader`, and `Paper analysis`.

```ts
expect(screen.getByRole("button", { name: "Analyze paper" })).toBeEnabled();
expect(screen.getByRole("button", { name: "PDF support coming soon" })).toBeDisabled();
expect(screen.queryByText(/Build ladder/i)).toBeNull();
```

- [ ] **Step 2: Run the page tests and verify old-flow failures**

Run: `npm test -- src/app/page.test.tsx`

Expected: FAIL because the current page still renders `Build ladder` and the four-card dashboard.

- [ ] **Step 3: Implement the import and shell components**

`ImportWorkspace` receives:

```ts
interface ImportWorkspaceProps {
  value: string;
  status: WorkspaceState["status"];
  error: string | null;
  onChange(value: string): void;
  onLoadSample(): void;
  onAnalyze(): void;
}
```

`WorkspaceHeader` receives the title and status plus placeholder Back to library and compact utility buttons. `ReadingWorkspace` renders semantic `nav`, `article`, and `aside` regions with temporary content slots.

- [ ] **Step 4: Make `page.tsx` a thin composition root**

```tsx
export default function HomePage() {
  const workspace = usePaperWorkspace();

  if (workspace.state.mode === "import") {
    return <ImportWorkspace {...workspace.importProps} />;
  }

  return <ReadingWorkspace workspace={workspace} />;
}
```

Expose `importProps` as a view model or pass explicit values; do not move state transitions into the page.

- [ ] **Step 5: Establish the continuous workspace CSS**

Replace dashboard grid rules with `.workspace-header`, `.reading-workspace`, `.paper-navigation`, `.paper-reader`, and `.analysis-sidebar`. Use `grid-template-columns: minmax(220px, 240px) minmax(520px, 1fr) minmax(380px, 420px)`, a 56 px header, warm neutral app background, white reader, restrained teal accents, and visible `:focus-visible`. At widths below 1100 px, collapse the left column; below 850 px, stack or drawer-style the analysis region while preserving the reader.

Update layout metadata description to “Understand the paper. Capture how you learned it.”

- [ ] **Step 6: Run page tests**

Run: `npm test -- src/app/page.test.tsx`

Expected: PASS for import and workspace-shell state tests.

- [ ] **Step 7: Commit the corrected product states**

```bash
git add src/app src/components/workspace/ImportWorkspace.tsx src/components/workspace/WorkspaceHeader.tsx src/components/workspace/ReadingWorkspace.tsx
git commit -m "feat: replace dashboard with reading workspace"
```

---

### Task 6: Build document navigation, reader annotations, and selection anchoring

**Files:**

- Create: `src/components/workspace/PaperNavigation.tsx`
- Create: `src/components/workspace/AnnotationControls.tsx`
- Create: `src/components/workspace/PaperSection.tsx`
- Create: `src/components/workspace/SelectionActionMenu.tsx`
- Create: `src/components/workspace/PaperReader.tsx`
- Modify: `src/components/workspace/ReadingWorkspace.tsx`
- Modify: `src/app/page.test.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**

- Consumes: analyzed sections, annotations, visibility state, `focusSource`, `toggleAnnotation`, and `startInquiry` from the workspace hook.
- Produces: section navigation, accessible source annotations, annotation-to-analysis selection, and selection-derived `SourceAnchor` inquiry requests.

- [ ] **Step 1: Add failing reader interaction tests**

Test section navigation and annotation selection:

```ts
fireEvent.click(screen.getByRole("button", { name: /Attention annotation/i }));
expect(screen.getByRole("tab", { name: "Concepts" })).toHaveAttribute("aria-selected", "true");
expect(screen.getByTestId("paper-block-block_1")).toHaveAttribute("data-focused", "true");
```

Test each annotation toggle, and test the selection flow by mocking `window.getSelection()` with a range inside a block carrying `data-paper-id`, `data-section-id`, and `data-block-id`. After `mouseUp`, expect the contextual menu and start `Explain reasoning`; assert the inquiry panel later displays the exact selected quote and section.

- [ ] **Step 2: Run the page tests and verify reader failures**

Run: `npm test -- src/app/page.test.tsx`

Expected: FAIL because navigation, annotations, and selection actions are absent.

- [ ] **Step 3: Implement navigation and annotation controls**

`PaperNavigation` renders Overview, all sections with concept/claim counts, and disabled/informational Figures, Formulas, and References entries. Section buttons call `focusSource` using the first block anchor. Use `aria-current="location"` for the active section.

`AnnotationControls` renders three pressed-state buttons labeled Concepts, Claims, and Evidence, each calling `toggleAnnotation(type)`.

- [ ] **Step 4: Implement source blocks and accessible annotations**

`PaperSection` renders stable data attributes and segments text by annotation offsets. Concept annotations use an underline class, claims a quiet highlight/side treatment, and evidence a small marker. Each annotation segment is a semantic button whose accessible name includes its label and category and whose click calls `selectAnalysisItem` with the annotation's linked tab and source.

If annotations overlap, prefer the higher-priority order evidence, claim, concept and render one interactive segment; do not create invalid nested buttons.

- [ ] **Step 5: Convert DOM selection to a source anchor immediately**

`PaperReader` reads the selection's nearest source-block element, computes offsets against the block text, and calls the pure `createSourceAnchor` helper. It stores only the returned `SourceAnchor` in ephemeral menu state. `SelectionActionMenu` maps its four actions to inquiry types:

```ts
const selectionActions = [
  ["Explain term", "term"],
  ["Explain reasoning", "logic"],
  ["Why does this matter?", "application"],
  ["Ask about selection", "freeform"]
] as const;
```

Keyboard users can focus a whole block and invoke `Ask about this passage`, producing a full-block anchor.

- [ ] **Step 6: Run page and transition tests**

Run:

```bash
npm test -- src/app/page.test.tsx src/features/paper-workspace/__tests__/workspaceTransitions.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit the source-grounded reader**

```bash
git add src/components/workspace src/app/page.test.tsx src/app/globals.css
git commit -m "feat: add source-grounded paper reader"
```

---

### Task 7: Build automatic analysis tabs and explicit inquiry entry points

**Files:**

- Create: `src/components/workspace/OverviewPanel.tsx`
- Create: `src/components/workspace/ArgumentPanel.tsx`
- Create: `src/components/workspace/ConceptIndexPanel.tsx`
- Create: `src/components/workspace/InteractionHistoryPanel.tsx`
- Create: `src/components/workspace/AnalysisSidebar.tsx`
- Modify: `src/components/workspace/ReadingWorkspace.tsx`
- Modify: `src/app/page.test.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**

- Consumes: `PaperAnalysis`, active tab/item, interaction-history view model, and source/inquiry commands.
- Produces: automatic analysis visible before inquiry, accessible tabs, structured argument outline, concept exploration, and the specified interaction empty state.

- [ ] **Step 1: Add failing analysis-sidebar tests**

After loading the sample, assert automatic overview content is visible before any inquiry. Switch through tabs using accessible roles. On Arguments, expand a nested node, invoke `View in paper`, and invoke `Ask about this`. On Concepts, click `Explore`. On Interactions before inquiry, assert exact copy:

```ts
expect(
  screen.getByText(
    "Questions you ask while reading will be captured here with their paper context and follow-up paths."
  )
).toBeTruthy();
```

Assert no familiarity combobox or “Do you know” prompt exists.

- [ ] **Step 2: Run tests and verify missing-sidebar failures**

Run: `npm test -- src/app/page.test.tsx`

Expected: FAIL because the automatic analysis tabs are not implemented.

- [ ] **Step 3: Implement accessible tabs and overview**

`AnalysisSidebar` uses `role="tablist"`, buttons with `role="tab"`, `aria-selected`, and matching `tabpanel` IDs. Overview renders research question, contributions, method, findings, and limitations. Each `View in paper` calls `selectAnalysisItem(id, "overview", source)`.

- [ ] **Step 4: Implement the recursive argument outline**

Render nested `<ul>` elements, local expansion state keyed by node ID, and node-type labels. Each node supports `View in paper`, `Ask about this`, and `Explain relation` when `relation` exists. Both inquiry actions explicitly call `startInquiry`; expanding a node never creates an inquiry.

- [ ] **Step 5: Implement the categorized concept index and interaction history**

Group concepts by all four categories. Each item shows name, paper-specific description, source section, importance, `View in paper`, and `Explore`. `Explore` starts a term inquiry with the concept's source and a question `How does ${name} work in this paper?`.

Interaction history lists original question, section title, quote, resolution, and saved badge. Clicking an entry reopens that inquiry; an empty list renders the exact specified empty-state copy.

- [ ] **Step 6: Run page tests**

Run: `npm test -- src/app/page.test.tsx`

Expected: PASS for overview, tabs, argument, concepts, and empty-history behavior.

- [ ] **Step 7: Commit automatic analysis UI**

```bash
git add src/components/workspace src/app/page.test.tsx src/app/globals.css
git commit -m "feat: add automatic paper analysis sidebar"
```

---

### Task 8: Build inquiry mode, recursive ladder, interaction history, and knowledge capture

**Files:**

- Create: `src/components/workspace/InquiryTree.tsx`
- Create: `src/components/workspace/SaveKnowledgeDialog.tsx`
- Create: `src/components/workspace/InquiryPanel.tsx`
- Modify: `src/components/workspace/AnalysisSidebar.tsx`
- Modify: `src/app/page.test.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**

- Consumes: active `LearningInquiry`, `submitFollowUp`, `startInquiry`, `closeInquiry`, `focusSource`, and `saveKnowledge`.
- Produces: contextual inquiry display, explicit recursive child creation, saved-state feedback, and fully populated interaction history.

- [ ] **Step 1: Add failing inquiry and knowledge-capture integration tests**

Start a concept inquiry and assert source section, quote, type, original question, answer, reasoning, concepts, sources, and suggestions. Confirm a suggested follow-up and expect it beneath the root, then submit a freeform follow-up beneath that child and expect a second nested level.

Open Save to knowledge base, edit the title, choose `paper_specific_insight`, save, return to Interactions, and assert the saved badge and edited title are present where appropriate.

```ts
fireEvent.click(screen.getByRole("button", { name: "Save to knowledge base" }));
fireEvent.change(screen.getByLabelText("Knowledge title"), {
  target: { value: "Why attention parallelizes" }
});
fireEvent.click(screen.getByRole("button", { name: "Save knowledge" }));
expect(screen.getByText("Saved to knowledge base")).toBeTruthy();
```

- [ ] **Step 2: Run tests and verify inquiry-panel failures**

Run: `npm test -- src/app/page.test.tsx`

Expected: FAIL because inquiry mode and knowledge capture are not rendered.

- [ ] **Step 3: Implement inquiry mode and contextual answer**

`AnalysisSidebar` renders `InquiryPanel` when `sidebarMode === "inquiry"`. The panel includes Back to paper analysis; source section and quote; type; original question; structured answer; ordered reasoning chain; involved concepts; source buttons; suggestions; recursive tree; follow-up input; and save action. Back switches mode without deleting history or unmounting the reader.

- [ ] **Step 4: Implement the explicit recursive inquiry tree**

`InquiryTree` recursively renders nodes and passes the chosen node ID to the follow-up composer. A suggested follow-up remains a button until clicked; only that click calls `submitFollowUp(inquiryId, parentNodeId, question, type, source)`. Do not iterate over answer concepts or suggestions to construct children automatically.

- [ ] **Step 5: Implement the knowledge dialog**

Use a labeled native `<dialog>` when supported, with a test-friendly `role="dialog"` fallback container. The editable form includes all five knowledge types, title, included source, included question, included reasoning chain, and related concepts. On submit, build a `KnowledgeCandidate` with a dependency-provided ID through the hook command and dispatch `knowledgeSaved`.

- [ ] **Step 6: Run focused and full tests**

Run:

```bash
npm test -- src/app/page.test.tsx src/features/paper-workspace/__tests__ src/modules/inquiry/__tests__
npm test
```

Expected: focused tests PASS; full retained Phase 0 suite and new tests PASS.

- [ ] **Step 7: Commit inquiry and capture UI**

```bash
git add src/components/workspace src/app/page.test.tsx src/app/globals.css
git commit -m "feat: add recursive inquiries and knowledge capture"
```

---

### Task 9: Remove superseded UI, update architecture documentation, and verify release quality

**Files:**

- Delete: `src/components/PaperInput.tsx`
- Delete: `src/components/ConceptList.tsx`
- Delete: `src/components/ConceptCard.tsx`
- Delete: `src/components/TutorPanel.tsx`
- Delete: `src/components/ReviewPreview.tsx`
- Modify: `README.md`
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/ARCHITECTURE_RULES.md`
- Verify: all source and test files

**Interfaces:**

- Consumes: the completed Phase UI-1 application.
- Produces: no dead familiarity-first UI imports, accurate architecture documentation, and verified formatting/build quality while retaining all Phase 0 domain services.

- [ ] **Step 1: Prove old UI is unreferenced before deletion**

Run:

```bash
rg "PaperInput|ConceptList|ConceptCard|TutorPanel|ReviewPreview|Build ladder" src
```

Expected: no mounted source references; any matches should be limited to obsolete files being deleted. If a new test still mentions `Build ladder`, it must only assert absence.

- [ ] **Step 2: Delete the superseded presentational components**

Remove the five files listed above. Do not remove modules under `src/modules/tutor-agent`, `src/modules/review-system`, `src/modules/user-knowledge`, or their server use-cases/API routes.

- [ ] **Step 3: Update product and architecture documentation**

README must describe the corrected flow:

```text
Paste or load paper text
-> automatic paper analysis
-> source-linked reading
-> explicit contextual inquiry
-> recursive follow-up path
-> in-memory knowledge capture
```

Document `paper-analysis`, `inquiry`, and `features/paper-workspace`; state that the five old UI components were superseded because they encoded the familiarity-first dashboard. Update architecture rules with provider-output validation and the rule that workspace transitions stay outside React components.

- [ ] **Step 4: Format the repository**

Run: `npm run format`

Expected: Prettier completes without errors. Inspect `git status --short` and ensure `next-env.d.ts` remains the user's pre-existing change, not part of the implementation commits.

- [ ] **Step 5: Run lint and typecheck**

Run:

```bash
npm run lint
npm run typecheck
```

Expected: both commands exit 0 with no errors.

- [ ] **Step 6: Run the full tests and production build**

Run:

```bash
npm test
npm run build
```

Expected: all tests PASS and Next.js reports a successful production build.

- [ ] **Step 7: Verify the acceptance criteria manually**

Start `npm run dev`, open the local app, and verify:

1. Import screen contains no ladder, tutor, familiarity, or review UI.
2. Analyze opens the three-column workspace with the paper visually primary.
3. Overview, Arguments, and Concepts are populated before inquiry.
4. Section and `View in paper` actions focus stable source blocks.
5. Concept, selection, and argument actions open contextual inquiries.
6. Confirmed/submitted follow-ups form only the intended recursive branches.
7. Interactions retains questions, context, resolution, and saved state.
8. Knowledge capture saves only in memory.
9. Focus indicators, tabs, annotation controls, tree actions, and dialog are keyboard-operable.
10. Narrow desktop/tablet layout preserves the reader and collapses secondary navigation appropriately.

- [ ] **Step 8: Commit cleanup and documentation**

```bash
git add README.md docs/ARCHITECTURE.md docs/ARCHITECTURE_RULES.md src/components
git commit -m "docs: finalize Phase UI-1 workspace"
```

- [ ] **Step 9: Record final evidence**

Run:

```bash
git status --short
git log --oneline -10
```

Expected: only the pre-existing `next-env.d.ts` modification remains outside the Phase UI-1 commits. Report files changed, components added/removed, retained Phase 0 services, deviations, UI limitations, and the exact successful verification commands.
