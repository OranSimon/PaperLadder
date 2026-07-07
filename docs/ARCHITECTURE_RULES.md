# Architecture Rules

- React components do not directly access repositories.
- React components do not call LLM providers.
- React components do not contain cross-module product workflows.
- API route handlers stay thin and call use-cases.
- Cross-module workflows live in `src/server/use-cases`.
- Feature modules validate user-generated, external, and provider-generated data with Zod.
- The `llm` module is the only place future LLM SDK calls may be introduced.
- Phase 0 repositories are in-memory only.
- Python worker assumptions stay outside UI components and core React state.
