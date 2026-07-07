# PaperLadder Architecture

PaperLadder Phase 0 is a single Next.js app at the repository root.

The dependency direction is:

```text
React UI -> API routes/use-cases -> modules/services/repositories -> mock providers
```

`src/app` owns pages and API routes. `src/components` owns presentational React components. `src/modules` owns domain types, schemas, service interfaces, and in-memory implementations. `src/server/use-cases` owns product workflows.

The core loop is raw text ingestion, mock paper structure creation, mock concept extraction, user familiarity updates, mock tutor explanation, child concept creation, and review card preview.
