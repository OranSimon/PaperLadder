# PaperLadder Architecture

PaperLadder is a single Next.js app. Phase UI-1 adds a paper-primary reading workspace while retaining the Phase 0 domain services and API surface.

The dependency direction is:

```text
React UI -> API routes/use-cases -> modules/services/repositories -> mock providers
```

`src/app` owns pages and API routes. `src/components/workspace` owns presentational reading-workspace components. `src/features/paper-workspace` owns client-side workspace state, view models, injected dependencies, and transitions. `src/modules` owns domain types, schemas, service interfaces, mock providers, and in-memory implementations. `src/server/use-cases` owns server-side cross-module product workflows.

The active flow is:

```text
Paste or load paper text
-> automatic paper analysis
-> source-linked reading
-> explicit contextual inquiry
-> recursive follow-up path
-> in-memory knowledge capture
```

## Workspace boundaries

- `paper-analysis` produces a validated overview, arguments, and concepts whose citations point to stable paper blocks.
- `inquiry` produces validated, contextual answers and suggested follow-ups rooted in a concept, argument, or selected passage.
- `features/paper-workspace` coordinates import, analysis, source focus, inquiry trees, interaction history, and in-memory saved knowledge. React components render its state and dispatch user intent; they do not implement transitions.

The paper reader is the primary workspace surface. Analysis and interaction navigation are secondary columns that can collapse at narrower desktop and tablet widths without replacing the reader.

## Retained Phase 0 services

The `tutor-agent`, `review-system`, `user-knowledge`, `concept-graph`, `concept-extraction`, `processing-jobs`, and `llm` modules remain part of the architecture, along with their server use-cases and API routes. They are not removed merely because the familiarity-first dashboard is no longer mounted.

The former `PaperInput`, `ConceptList`, `ConceptCard`, `TutorPanel`, and `ReviewPreview` components were removed because they encoded that superseded dashboard. Their removal is a presentation cleanup, not a removal of domain capability.
