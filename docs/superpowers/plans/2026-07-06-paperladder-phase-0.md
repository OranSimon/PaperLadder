# PaperLadder Phase 0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a runnable Phase 0 PaperLadder Next.js app that demonstrates prerequisite-driven paper learning with mock services, strong TypeScript boundaries, Zod validation, in-memory repositories, tests, and architecture docs.

**Architecture:** Use a single Next.js app at the repository root. Keep product workflows in `src/server/use-cases`, domain contracts and module logic in `src/modules`, and React components mostly presentational under `src/components`. Use in-memory repositories and mock providers behind interfaces so future database, LLM, vector, and Python worker integrations can replace Phase 0 implementations without changing UI workflows.

**Tech Stack:** Next.js App Router, React, TypeScript strict mode, Zod, Vitest, Testing Library, ESLint, Prettier, in-memory repositories.

## Global Constraints

- Phase 0 is a single Next.js application at the repository root.
- Use TypeScript strict mode.
- Use Zod for runtime validation of user-generated, external, and provider-generated data.
- Use Vitest for unit tests.
- Use ESLint and Prettier for code quality.
- Use in-memory repositories only.
- No real PDF parsing.
- No arXiv fetching.
- No DOI fetching.
- No real LLM provider integration.
- No OpenAI, Anthropic, Gemini, or local model SDK calls.
- No Python worker execution.
- No Redis, BullMQ, Celery, or another queue.
- No PostgreSQL or ORM integration.
- No vector storage.
- No full spaced-repetition scheduling.
- No authentication; API routes use `demo-user`.
- No direct database access from UI components.
- No direct LLM calls from UI components.
- No business workflows inside React components.
- Cross-module workflows live in explicit files under `src/server/use-cases`.

---

## File Structure Map

Create this project structure:

```text
app files:
  package.json
  tsconfig.json
  next.config.mjs
  vitest.config.ts
  eslint.config.mjs
  prettier.config.mjs
  src/app/globals.css
  src/app/layout.tsx
  src/app/page.tsx

components:
  src/components/PaperInput.tsx
  src/components/ConceptList.tsx
  src/components/ConceptCard.tsx
  src/components/TutorPanel.tsx
  src/components/ReviewPreview.tsx

api routes:
  src/app/api/papers/route.ts
  src/app/api/concepts/extract/route.ts
  src/app/api/concepts/state/route.ts
  src/app/api/tutor/explain/route.ts
  src/app/api/review/route.ts

server wiring:
  src/server/repositories.ts
  src/server/use-cases/ingestPaperText.ts
  src/server/use-cases/extractConceptsForPaper.ts
  src/server/use-cases/explainUnfamiliarConcept.ts
  src/server/use-cases/updateUserConceptFamiliarity.ts
  src/server/use-cases/generateReviewCards.ts

modules:
  src/modules/shared/errors.ts
  src/modules/shared/ids.ts
  src/modules/shared/result.ts
  src/modules/shared/validation.ts
  src/modules/shared/testUtils.ts
  src/modules/paper-structure/types.ts
  src/modules/paper-structure/schemas.ts
  src/modules/paper-ingestion/types.ts
  src/modules/paper-ingestion/schemas.ts
  src/modules/paper-ingestion/service.ts
  src/modules/paper-ingestion/mockRawTextIngestionService.ts
  src/modules/concept-extraction/types.ts
  src/modules/concept-extraction/schemas.ts
  src/modules/concept-extraction/service.ts
  src/modules/concept-extraction/mockConceptExtractor.ts
  src/modules/concept-graph/types.ts
  src/modules/concept-graph/schemas.ts
  src/modules/concept-graph/service.ts
  src/modules/concept-graph/inMemoryConceptGraphRepository.ts
  src/modules/user-knowledge/types.ts
  src/modules/user-knowledge/schemas.ts
  src/modules/user-knowledge/service.ts
  src/modules/user-knowledge/inMemoryUserKnowledgeRepository.ts
  src/modules/tutor-agent/types.ts
  src/modules/tutor-agent/schemas.ts
  src/modules/tutor-agent/service.ts
  src/modules/tutor-agent/mockTutorAgent.ts
  src/modules/review-system/types.ts
  src/modules/review-system/schemas.ts
  src/modules/review-system/service.ts
  src/modules/review-system/mockReviewGenerator.ts
  src/modules/processing-jobs/types.ts
  src/modules/processing-jobs/schemas.ts
  src/modules/processing-jobs/service.ts
  src/modules/processing-jobs/inMemoryProcessingJobRepository.ts
  src/modules/llm/types.ts
  src/modules/llm/schemas.ts
  src/modules/llm/provider.ts
  src/modules/llm/mockProvider.ts

tests:
  src/modules/paper-ingestion/__tests__/paperIngestion.test.ts
  src/modules/concept-extraction/__tests__/conceptExtraction.test.ts
  src/modules/concept-graph/__tests__/recursiveConceptGraph.test.ts
  src/modules/user-knowledge/__tests__/userKnowledge.test.ts
  src/modules/tutor-agent/__tests__/tutorAgent.test.ts
  src/modules/review-system/__tests__/reviewSystem.test.ts

docs:
  docs/ARCHITECTURE.md
  docs/ARCHITECTURE_RULES.md
  docs/DEVELOPMENT.md
  docs/ROADMAP.md
  docs/FUTURE_PYTHON_WORKER.md
```

---

### Task 1: Scaffold Next.js, Tooling, and App Shell

**Files:**

- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.mjs`
- Create: `vitest.config.ts`
- Create: `eslint.config.mjs`
- Create: `prettier.config.mjs`
- Create: `src/app/globals.css`
- Create: `src/app/layout.tsx`
- Create: `src/app/page.tsx`

**Interfaces:**

- Produces: npm scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:watch`, `format`.
- Produces: path alias `@/*` for `src/*`.

- [ ] **Step 1: Create package manifest**

Write `package.json`:

```json
{
  "name": "paperladder",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "format": "prettier --write ."
  },
  "dependencies": {
    "next": "^15.1.6",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "@eslint/eslintrc": "^3.2.0",
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.1.0",
    "@types/node": "^22.10.7",
    "@types/react": "^19.0.7",
    "@types/react-dom": "^19.0.3",
    "@vitejs/plugin-react": "^4.3.4",
    "eslint": "^9.18.0",
    "eslint-config-next": "^15.1.6",
    "jsdom": "^26.0.0",
    "prettier": "^3.4.2",
    "typescript": "^5.7.3",
    "vitest": "^3.0.4"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run:

```bash
npm install
```

Expected: `package-lock.json` is created and npm exits with code `0`.

- [ ] **Step 3: Add TypeScript configuration**

Write `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "es2022"],
    "allowJs": false,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "baseUrl": ".",
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 4: Add Next.js, Vitest, ESLint, and Prettier config**

Write `next.config.mjs`:

```js
/** @type {import('next').NextConfig} */
const nextConfig = {};

export default nextConfig;
```

Write `vitest.config.ts`:

```ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    passWithNoTests: true,
    setupFiles: []
  },
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname
    }
  }
});
```

Write `eslint.config.mjs`:

```js
import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const baseDirectory = dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({ baseDirectory });

export default [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [".next/**", "node_modules/**", "coverage/**"]
  }
];
```

Write `prettier.config.mjs`:

```js
const config = {
  semi: true,
  singleQuote: false,
  trailingComma: "none",
  printWidth: 100
};

export default config;
```

- [ ] **Step 5: Add app shell**

Write `src/app/layout.tsx`:

```tsx
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperLadder",
  description: "Prerequisite-driven research paper learning"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

Write `src/app/page.tsx`:

```tsx
export default function HomePage() {
  return (
    <main className="app-shell">
      <section className="workspace">
        <div>
          <p className="eyebrow">PaperLadder Phase 0</p>
          <h1>Turn a paper into a prerequisite ladder.</h1>
          <p className="lede">
            Paste research text, extract mock concepts, mark what you know, and preview review
            cards.
          </p>
        </div>
      </section>
    </main>
  );
}
```

Write `src/app/globals.css`:

```css
:root {
  color-scheme: light;
  --background: #f6f4ef;
  --foreground: #1e2428;
  --panel: #ffffff;
  --muted: #657078;
  --border: #d8dfe3;
  --accent: #0f766e;
  --accent-strong: #115e59;
  --warning: #a16207;
  --surface: #e9f2f1;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: var(--background);
  color: var(--foreground);
  font-family:
    Inter,
    ui-sans-serif,
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;
}

button,
textarea,
select {
  font: inherit;
}

button {
  cursor: pointer;
}

.app-shell {
  min-height: 100vh;
  padding: 32px;
}

.workspace {
  width: min(1180px, 100%);
  margin: 0 auto;
}

.eyebrow {
  margin: 0 0 8px;
  color: var(--accent-strong);
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  max-width: 760px;
  font-size: 2.5rem;
  line-height: 1.05;
}

.lede {
  max-width: 660px;
  color: var(--muted);
  font-size: 1rem;
  line-height: 1.6;
}
```

- [ ] **Step 6: Verify tooling**

Run:

```bash
npm run lint
npm run typecheck
npm run test
```

Expected: lint and typecheck pass. Test command exits successfully with no tests found or with an empty-suite success depending on Vitest version.

- [ ] **Step 7: Commit**

Run:

```bash
git add package.json package-lock.json tsconfig.json next.config.mjs vitest.config.ts eslint.config.mjs prettier.config.mjs src/app
git commit -m "chore: scaffold PaperLadder app"
```

---

### Task 2: Shared Utilities and Paper Structure Schemas

**Files:**

- Create: `src/modules/shared/errors.ts`
- Create: `src/modules/shared/ids.ts`
- Create: `src/modules/shared/result.ts`
- Create: `src/modules/shared/validation.ts`
- Create: `src/modules/shared/testUtils.ts`
- Create: `src/modules/paper-structure/types.ts`
- Create: `src/modules/paper-structure/schemas.ts`
- Create: `src/modules/paper-structure/service.ts`

**Interfaces:**

- Produces: `makeId(prefix: string): string`
- Produces: `parseOrThrow<T>(schema: z.ZodSchema<T>, value: unknown): T`
- Produces: `PaperStructure`, `PaperSection`, `SourceSpan`, `Paper`
- Produces: `paperStructureSchema`, `paperSectionSchema`, `sourceSpanSchema`, `paperSchema`
- Produces: `getSectionText(section: PaperSection): string`

- [ ] **Step 1: Write shared utility files**

Write `src/modules/shared/errors.ts`:

```ts
export class ValidationError extends Error {
  constructor(
    message: string,
    public readonly details: unknown
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}
```

Write `src/modules/shared/ids.ts`:

```ts
export type Brand<TValue, TBrand extends string> = TValue & { readonly __brand: TBrand };

export function makeId(prefix: string): string {
  const randomPart = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${prefix}_${randomPart}`;
}
```

Write `src/modules/shared/result.ts`:

```ts
export type Result<TValue, TError = Error> =
  { ok: true; value: TValue } | { ok: false; error: TError };

export function ok<TValue>(value: TValue): Result<TValue> {
  return { ok: true, value };
}

export function err<TError extends Error>(error: TError): Result<never, TError> {
  return { ok: false, error };
}
```

Write `src/modules/shared/validation.ts`:

```ts
import type { z } from "zod";
import { ValidationError } from "./errors";

export function parseOrThrow<T>(schema: z.ZodSchema<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError("Invalid structured data", result.error.flatten());
  }
  return result.data;
}
```

Write `src/modules/shared/testUtils.ts`:

```ts
export const demoUserId = "user_demo";

export function samplePaperText(): string {
  return [
    "Abstract",
    "We study transformer attention for retrieval augmented generation.",
    "Method",
    "The model uses embeddings, cosine similarity, and a cross entropy objective."
  ].join("\n\n");
}
```

- [ ] **Step 2: Write paper structure schemas and types**

Write `src/modules/paper-structure/schemas.ts`:

```ts
import { z } from "zod";

export const sourceSpanSchema = z.object({
  sectionId: z.string().min(1),
  paragraphIndex: z.number().int().nonnegative(),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative()
});

export const paperSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  paragraphs: z.array(z.string().min(1)).min(1),
  sourceSpan: sourceSpanSchema
});

export const paperStructureSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  abstract: z.string().optional(),
  sections: z.array(paperSectionSchema).min(1),
  createdAt: z.string().datetime()
});

export const paperSchema = paperStructureSchema;
```

Write `src/modules/paper-structure/types.ts`:

```ts
import type { z } from "zod";
import type { Brand } from "@/modules/shared/ids";
import { paperSchema, paperSectionSchema, paperStructureSchema, sourceSpanSchema } from "./schemas";

export type PaperId = Brand<string, "PaperId">;
export type PaperSectionId = Brand<string, "PaperSectionId">;
export type SourceSpan = z.infer<typeof sourceSpanSchema>;
export type PaperSection = z.infer<typeof paperSectionSchema>;
export type PaperStructure = z.infer<typeof paperStructureSchema>;
export type Paper = z.infer<typeof paperSchema>;
```

Write `src/modules/paper-structure/service.ts`:

```ts
import type { PaperSection } from "./types";

export function getSectionText(section: PaperSection): string {
  return section.paragraphs.join("\n\n");
}
```

- [ ] **Step 3: Verify typecheck**

Run:

```bash
npm run typecheck
```

Expected: PASS.

- [ ] **Step 4: Commit**

Run:

```bash
git add src/modules/shared src/modules/paper-structure
git commit -m "feat: add shared utilities and paper structure schema"
```

---

### Task 3: Paper Ingestion Module With Validation Test

**Files:**

- Create: `src/modules/paper-ingestion/types.ts`
- Create: `src/modules/paper-ingestion/schemas.ts`
- Create: `src/modules/paper-ingestion/service.ts`
- Create: `src/modules/paper-ingestion/mockRawTextIngestionService.ts`
- Create: `src/modules/paper-ingestion/__tests__/paperIngestion.test.ts`

**Interfaces:**

- Consumes: `PaperStructure` from `src/modules/paper-structure/types.ts`
- Produces: `PaperIngestionInput`
- Produces: `PaperIngestionService.ingest(input: PaperIngestionInput): Promise<PaperStructure>`
- Produces: `MockRawTextIngestionService`

- [ ] **Step 1: Write failing paper ingestion tests**

Write `src/modules/paper-ingestion/__tests__/paperIngestion.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { paperIngestionInputSchema } from "../schemas";
import { MockRawTextIngestionService } from "../mockRawTextIngestionService";

describe("paper ingestion", () => {
  it("rejects blank raw text", () => {
    expect(() => paperIngestionInputSchema.parse({ kind: "raw_text", text: "   " })).toThrow();
  });

  it("turns raw text into a paper structure with source spans", async () => {
    const service = new MockRawTextIngestionService();
    const paper = await service.ingest({
      kind: "raw_text",
      text: "Abstract\n\nTransformers use attention.\n\nMethod\n\nEmbeddings support retrieval."
    });

    expect(paper.title).toBe("Untitled Research Paper");
    expect(paper.sections).toHaveLength(2);
    expect(paper.sections[0]?.sourceSpan.sectionId).toBe(paper.sections[0]?.id);
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- src/modules/paper-ingestion/__tests__/paperIngestion.test.ts
```

Expected: FAIL because paper ingestion files do not exist.

- [ ] **Step 3: Implement paper ingestion module**

Write `src/modules/paper-ingestion/schemas.ts`:

```ts
import { z } from "zod";

export const paperIngestionInputSchema = z.object({
  kind: z.literal("raw_text"),
  text: z.string().trim().min(20, "Paste at least 20 characters of paper text")
});
```

Write `src/modules/paper-ingestion/types.ts`:

```ts
import type { z } from "zod";
import type { PaperStructure } from "@/modules/paper-structure/types";
import type { paperIngestionInputSchema } from "./schemas";

export type PaperIngestionInput = z.infer<typeof paperIngestionInputSchema>;

export interface PaperIngestionService {
  ingest(input: PaperIngestionInput): Promise<PaperStructure>;
}
```

Write `src/modules/paper-ingestion/service.ts`:

```ts
export type { PaperIngestionInput, PaperIngestionService } from "./types";
```

Write `src/modules/paper-ingestion/mockRawTextIngestionService.ts`:

```ts
import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import type { PaperStructure } from "@/modules/paper-structure/types";
import { paperIngestionInputSchema } from "./schemas";
import type { PaperIngestionInput, PaperIngestionService } from "./types";

export class MockRawTextIngestionService implements PaperIngestionService {
  async ingest(input: PaperIngestionInput): Promise<PaperStructure> {
    const parsed = parseOrThrow(paperIngestionInputSchema, input);
    const chunks = parsed.text
      .split(/\n{2,}/)
      .map((chunk) => chunk.trim())
      .filter(Boolean);

    const paragraphs = chunks.length > 0 ? chunks : [parsed.text.trim()];
    const paperId = makeId("paper");
    const midpoint = Math.max(1, Math.ceil(paragraphs.length / 2));
    const sectionGroups = [
      { title: "Abstract", paragraphs: paragraphs.slice(0, midpoint) },
      { title: "Method", paragraphs: paragraphs.slice(midpoint) }
    ].filter((section) => section.paragraphs.length > 0);

    const sections = sectionGroups.map((section, index) => {
      const id = makeId("section");
      return {
        id,
        title: section.title,
        paragraphs: section.paragraphs,
        sourceSpan: {
          sectionId: id,
          paragraphIndex: 0,
          startOffset: 0,
          endOffset: section.paragraphs.join("\n\n").length
        }
      };
    });

    return parseOrThrow(paperStructureSchema, {
      id: paperId,
      title: "Untitled Research Paper",
      abstract: sections[0]?.paragraphs.join("\n\n"),
      sections,
      createdAt: new Date().toISOString()
    });
  }
}
```

- [ ] **Step 4: Run test to verify pass**

Run:

```bash
npm run test -- src/modules/paper-ingestion/__tests__/paperIngestion.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add src/modules/paper-ingestion
git commit -m "feat: add mock paper ingestion"
```

---

### Task 4: Concept Extraction and Concept Graph

**Files:**

- Create: `src/modules/concept-extraction/types.ts`
- Create: `src/modules/concept-extraction/schemas.ts`
- Create: `src/modules/concept-extraction/service.ts`
- Create: `src/modules/concept-extraction/mockConceptExtractor.ts`
- Create: `src/modules/concept-extraction/__tests__/conceptExtraction.test.ts`
- Create: `src/modules/concept-graph/types.ts`
- Create: `src/modules/concept-graph/schemas.ts`
- Create: `src/modules/concept-graph/service.ts`
- Create: `src/modules/concept-graph/inMemoryConceptGraphRepository.ts`
- Create: `src/modules/concept-graph/__tests__/recursiveConceptGraph.test.ts`

**Interfaces:**

- Produces: `Concept`, `ConceptRelation`, `ConceptExtractionResult`
- Produces: `ConceptExtractor.extractFromPaperSection(input): Promise<ConceptExtractionResult>`
- Produces: `ConceptExtractor.extractFromExplanation(input): Promise<ConceptExtractionResult>`
- Produces: `ConceptGraphRepository` with `addConcepts`, `addRelations`, `listConcepts`, `listChildConcepts`

- [ ] **Step 1: Write failing concept extraction and graph tests**

Write `src/modules/concept-extraction/__tests__/conceptExtraction.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { conceptExtractionResultSchema } from "../schemas";
import { MockConceptExtractor } from "../mockConceptExtractor";

describe("concept extraction", () => {
  it("rejects extraction output without concept names", () => {
    expect(() =>
      conceptExtractionResultSchema.parse({
        concepts: [{ id: "concept_bad", name: "", description: "x", sourceSpans: [] }],
        relations: []
      })
    ).toThrow();
  });

  it("extracts structured mock concepts from a paper section", async () => {
    const extractor = new MockConceptExtractor();
    const result = await extractor.extractFromPaperSection({
      paperId: "paper_demo",
      sectionId: "section_demo",
      sectionTitle: "Method",
      text: "The transformer uses attention, embeddings, and cosine similarity."
    });

    expect(result.concepts.map((concept) => concept.name)).toContain("Attention");
    expect(result.relations.some((relation) => relation.type === "USED_IN_PAPER")).toBe(true);
  });
});
```

Write `src/modules/concept-graph/__tests__/recursiveConceptGraph.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { InMemoryConceptGraphRepository } from "../inMemoryConceptGraphRepository";

describe("concept graph", () => {
  it("stores child concepts under a parent concept", async () => {
    const graph = new InMemoryConceptGraphRepository();
    await graph.addConcepts([
      { id: "concept_parent", name: "Attention", description: "Token weighting.", sourceSpans: [] },
      {
        id: "concept_child",
        name: "Softmax",
        description: "Normalized exponential.",
        sourceSpans: []
      }
    ]);
    await graph.addRelations([
      {
        id: "relation_child",
        fromConceptId: "concept_child",
        toConceptId: "concept_parent",
        type: "CHILD_CONCEPT_OF"
      }
    ]);

    const children = await graph.listChildConcepts("concept_parent");
    expect(children).toHaveLength(1);
    expect(children[0]?.name).toBe("Softmax");
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- src/modules/concept-extraction/__tests__/conceptExtraction.test.ts src/modules/concept-graph/__tests__/recursiveConceptGraph.test.ts
```

Expected: FAIL because concept modules do not exist.

- [ ] **Step 3: Implement concept schemas, extractor, and graph repository**

Write `src/modules/concept-extraction/schemas.ts`:

```ts
import { z } from "zod";
import { sourceSpanSchema } from "@/modules/paper-structure/schemas";

export const conceptSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  sourceSpans: z.array(sourceSpanSchema)
});

export const conceptRelationTypeSchema = z.enum([
  "PREREQUISITE_OF",
  "RELATED_TO",
  "USED_IN_PAPER",
  "EXPLAINS_METHOD",
  "ALIAS_OF",
  "CHILD_CONCEPT_OF"
]);

export const conceptRelationSchema = z.object({
  id: z.string().min(1),
  fromConceptId: z.string().min(1),
  toConceptId: z.string().min(1),
  type: conceptRelationTypeSchema
});

export const conceptExtractionResultSchema = z.object({
  concepts: z.array(conceptSchema),
  relations: z.array(conceptRelationSchema)
});
```

Write `src/modules/concept-extraction/types.ts`:

```ts
import type { z } from "zod";
import type {
  conceptExtractionResultSchema,
  conceptRelationSchema,
  conceptRelationTypeSchema,
  conceptSchema
} from "./schemas";

export type Concept = z.infer<typeof conceptSchema>;
export type ConceptRelationType = z.infer<typeof conceptRelationTypeSchema>;
export type ConceptRelation = z.infer<typeof conceptRelationSchema>;
export type ConceptExtractionResult = z.infer<typeof conceptExtractionResultSchema>;

export interface ConceptExtractionInput {
  paperId: string;
  sectionId: string;
  sectionTitle: string;
  text: string;
}

export interface ExplanationConceptExtractionInput {
  parentConceptId: string;
  explanation: string;
}

export interface ConceptExtractor {
  extractFromPaperSection(input: ConceptExtractionInput): Promise<ConceptExtractionResult>;
  extractFromExplanation(
    input: ExplanationConceptExtractionInput
  ): Promise<ConceptExtractionResult>;
}
```

Write `src/modules/concept-extraction/service.ts`:

```ts
export type {
  Concept,
  ConceptExtractionInput,
  ConceptExtractionResult,
  ConceptExtractor,
  ConceptRelation,
  ConceptRelationType,
  ExplanationConceptExtractionInput
} from "./types";
```

Write `src/modules/concept-extraction/mockConceptExtractor.ts`:

```ts
import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { conceptExtractionResultSchema } from "./schemas";
import type {
  Concept,
  ConceptExtractionInput,
  ConceptExtractionResult,
  ConceptExtractor,
  ExplanationConceptExtractionInput
} from "./types";

const knownTerms = [
  "attention",
  "transformer",
  "embedding",
  "embeddings",
  "cosine similarity",
  "cross entropy",
  "retrieval",
  "softmax"
];

function normalizeName(term: string): string {
  return term
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
    .replace("Embeddings", "Embedding");
}

export class MockConceptExtractor implements ConceptExtractor {
  async extractFromPaperSection(input: ConceptExtractionInput): Promise<ConceptExtractionResult> {
    const text = input.text.toLowerCase();
    const matchedTerms = knownTerms.filter((term) => text.includes(term));
    const concepts: Concept[] = [...new Set(matchedTerms)].map((term) => ({
      id: makeId("concept"),
      name: normalizeName(term),
      description: `Mock concept extracted from the ${input.sectionTitle} section.`,
      sourceSpans: [
        {
          sectionId: input.sectionId,
          paragraphIndex: 0,
          startOffset: Math.max(0, text.indexOf(term)),
          endOffset: Math.max(0, text.indexOf(term)) + term.length
        }
      ]
    }));

    return parseOrThrow(conceptExtractionResultSchema, {
      concepts,
      relations: concepts.map((concept) => ({
        id: makeId("relation"),
        fromConceptId: concept.id,
        toConceptId: input.paperId,
        type: "USED_IN_PAPER"
      }))
    });
  }

  async extractFromExplanation(
    input: ExplanationConceptExtractionInput
  ): Promise<ConceptExtractionResult> {
    const text = input.explanation.toLowerCase();
    const matchedTerms = ["softmax", "probability distribution", "vector representation"].filter(
      (term) => text.includes(term)
    );
    const concepts = [...new Set(matchedTerms)].map((term) => ({
      id: makeId("concept"),
      name: normalizeName(term),
      description: "Mock child concept extracted from an explanation.",
      sourceSpans: []
    }));

    return parseOrThrow(conceptExtractionResultSchema, {
      concepts,
      relations: concepts.map((concept) => ({
        id: makeId("relation"),
        fromConceptId: concept.id,
        toConceptId: input.parentConceptId,
        type: "CHILD_CONCEPT_OF"
      }))
    });
  }
}
```

Write `src/modules/concept-graph/types.ts`:

```ts
export type {
  Concept,
  ConceptRelation,
  ConceptRelationType
} from "@/modules/concept-extraction/types";
```

Write `src/modules/concept-graph/schemas.ts`:

```ts
export {
  conceptRelationSchema,
  conceptRelationTypeSchema,
  conceptSchema
} from "@/modules/concept-extraction/schemas";
```

Write `src/modules/concept-graph/service.ts`:

```ts
import type { Concept, ConceptRelation } from "./types";

export interface ConceptGraphRepository {
  addConcepts(concepts: Concept[]): Promise<void>;
  addRelations(relations: ConceptRelation[]): Promise<void>;
  listConcepts(): Promise<Concept[]>;
  listRelations(): Promise<ConceptRelation[]>;
  listChildConcepts(parentConceptId: string): Promise<Concept[]>;
}
```

Write `src/modules/concept-graph/inMemoryConceptGraphRepository.ts`:

```ts
import type { ConceptGraphRepository } from "./service";
import type { Concept, ConceptRelation } from "./types";

export class InMemoryConceptGraphRepository implements ConceptGraphRepository {
  private readonly concepts = new Map<string, Concept>();
  private readonly relations = new Map<string, ConceptRelation>();

  async addConcepts(concepts: Concept[]): Promise<void> {
    for (const concept of concepts) {
      this.concepts.set(concept.id, concept);
    }
  }

  async addRelations(relations: ConceptRelation[]): Promise<void> {
    for (const relation of relations) {
      this.relations.set(relation.id, relation);
    }
  }

  async listConcepts(): Promise<Concept[]> {
    return [...this.concepts.values()];
  }

  async listRelations(): Promise<ConceptRelation[]> {
    return [...this.relations.values()];
  }

  async listChildConcepts(parentConceptId: string): Promise<Concept[]> {
    const childIds = [...this.relations.values()]
      .filter(
        (relation) =>
          relation.type === "CHILD_CONCEPT_OF" && relation.toConceptId === parentConceptId
      )
      .map((relation) => relation.fromConceptId);

    return childIds
      .map((conceptId) => this.concepts.get(conceptId))
      .filter((concept): concept is Concept => Boolean(concept));
  }
}
```

- [ ] **Step 4: Run tests to verify pass**

Run:

```bash
npm run test -- src/modules/concept-extraction/__tests__/conceptExtraction.test.ts src/modules/concept-graph/__tests__/recursiveConceptGraph.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add src/modules/concept-extraction src/modules/concept-graph
git commit -m "feat: add mock concept extraction and graph"
```

---

### Task 5: User Knowledge Repository

**Files:**

- Create: `src/modules/user-knowledge/types.ts`
- Create: `src/modules/user-knowledge/schemas.ts`
- Create: `src/modules/user-knowledge/service.ts`
- Create: `src/modules/user-knowledge/inMemoryUserKnowledgeRepository.ts`
- Create: `src/modules/user-knowledge/__tests__/userKnowledge.test.ts`

**Interfaces:**

- Produces: `UserKnowledgeRepository`
- Produces: `getConceptState(userId: string, conceptId: string): Promise<UserConceptState | null>`
- Produces: `setConceptState(input: SetUserConceptStateInput): Promise<UserConceptState>`
- Produces: `listConceptStates(userId: string): Promise<UserConceptState[]>`

- [ ] **Step 1: Write failing user knowledge test**

Write `src/modules/user-knowledge/__tests__/userKnowledge.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { InMemoryUserKnowledgeRepository } from "../inMemoryUserKnowledgeRepository";

describe("user knowledge", () => {
  it("sets and updates familiarity state for a concept", async () => {
    const repository = new InMemoryUserKnowledgeRepository();

    const firstState = await repository.setConceptState({
      userId: "user_demo",
      conceptId: "concept_attention",
      state: "unknown"
    });
    const secondState = await repository.setConceptState({
      userId: "user_demo",
      conceptId: "concept_attention",
      state: "known"
    });

    expect(firstState.state).toBe("unknown");
    expect(secondState.state).toBe("known");
    await expect(
      repository.getConceptState("user_demo", "concept_attention")
    ).resolves.toMatchObject({
      state: "known"
    });
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run:

```bash
npm run test -- src/modules/user-knowledge/__tests__/userKnowledge.test.ts
```

Expected: FAIL because user knowledge files do not exist.

- [ ] **Step 3: Implement user knowledge module**

Write `src/modules/user-knowledge/schemas.ts`:

```ts
import { z } from "zod";

export const userConceptFamiliaritySchema = z.enum([
  "unknown",
  "seen",
  "partially_known",
  "known",
  "mastered",
  "needs_review"
]);

export const userConceptStateSchema = z.object({
  userId: z.string().min(1),
  conceptId: z.string().min(1),
  state: userConceptFamiliaritySchema,
  updatedAt: z.string().datetime()
});

export const setUserConceptStateInputSchema = userConceptStateSchema.omit({ updatedAt: true });
```

Write `src/modules/user-knowledge/types.ts`:

```ts
import type { z } from "zod";
import type {
  setUserConceptStateInputSchema,
  userConceptFamiliaritySchema,
  userConceptStateSchema
} from "./schemas";

export type UserConceptFamiliarity = z.infer<typeof userConceptFamiliaritySchema>;
export type UserConceptState = z.infer<typeof userConceptStateSchema>;
export type SetUserConceptStateInput = z.infer<typeof setUserConceptStateInputSchema>;
```

Write `src/modules/user-knowledge/service.ts`:

```ts
import type { SetUserConceptStateInput, UserConceptState } from "./types";

export interface UserKnowledgeRepository {
  getConceptState(userId: string, conceptId: string): Promise<UserConceptState | null>;
  setConceptState(input: SetUserConceptStateInput): Promise<UserConceptState>;
  listConceptStates(userId: string): Promise<UserConceptState[]>;
}
```

Write `src/modules/user-knowledge/inMemoryUserKnowledgeRepository.ts`:

```ts
import { parseOrThrow } from "@/modules/shared/validation";
import { setUserConceptStateInputSchema, userConceptStateSchema } from "./schemas";
import type { UserKnowledgeRepository } from "./service";
import type { SetUserConceptStateInput, UserConceptState } from "./types";

function keyFor(userId: string, conceptId: string): string {
  return `${userId}:${conceptId}`;
}

export class InMemoryUserKnowledgeRepository implements UserKnowledgeRepository {
  private readonly states = new Map<string, UserConceptState>();

  async getConceptState(userId: string, conceptId: string): Promise<UserConceptState | null> {
    return this.states.get(keyFor(userId, conceptId)) ?? null;
  }

  async setConceptState(input: SetUserConceptStateInput): Promise<UserConceptState> {
    const parsed = parseOrThrow(setUserConceptStateInputSchema, input);
    const state = parseOrThrow(userConceptStateSchema, {
      ...parsed,
      updatedAt: new Date().toISOString()
    });
    this.states.set(keyFor(state.userId, state.conceptId), state);
    return state;
  }

  async listConceptStates(userId: string): Promise<UserConceptState[]> {
    return [...this.states.values()].filter((state) => state.userId === userId);
  }
}
```

- [ ] **Step 4: Run test to verify pass**

Run:

```bash
npm run test -- src/modules/user-knowledge/__tests__/userKnowledge.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add src/modules/user-knowledge
git commit -m "feat: add user knowledge repository"
```

---

### Task 6: Tutor Agent, Review System, Processing Jobs, and LLM Abstraction

**Files:**

- Create: `src/modules/tutor-agent/types.ts`
- Create: `src/modules/tutor-agent/schemas.ts`
- Create: `src/modules/tutor-agent/service.ts`
- Create: `src/modules/tutor-agent/mockTutorAgent.ts`
- Create: `src/modules/tutor-agent/__tests__/tutorAgent.test.ts`
- Create: `src/modules/review-system/types.ts`
- Create: `src/modules/review-system/schemas.ts`
- Create: `src/modules/review-system/service.ts`
- Create: `src/modules/review-system/mockReviewGenerator.ts`
- Create: `src/modules/review-system/__tests__/reviewSystem.test.ts`
- Create: `src/modules/processing-jobs/types.ts`
- Create: `src/modules/processing-jobs/schemas.ts`
- Create: `src/modules/processing-jobs/service.ts`
- Create: `src/modules/processing-jobs/inMemoryProcessingJobRepository.ts`
- Create: `src/modules/llm/types.ts`
- Create: `src/modules/llm/schemas.ts`
- Create: `src/modules/llm/provider.ts`
- Create: `src/modules/llm/mockProvider.ts`

**Interfaces:**

- Produces: `TutorAgent.explainConcept(input): Promise<TutorExplanation>`
- Produces: `ReviewGenerator.generate(input): Promise<ReviewCard[]>`
- Produces: `ProcessingJobRepository`
- Produces: `LLMProvider.generateStructured<T>(input): Promise<T>` and `generateText(input): Promise<string>`

- [ ] **Step 1: Write failing tutor and review tests**

Write `src/modules/tutor-agent/__tests__/tutorAgent.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { tutorExplanationSchema } from "../schemas";
import { MockTutorAgent } from "../mockTutorAgent";

describe("tutor agent", () => {
  it("rejects invalid tutor explanation output", () => {
    expect(() => tutorExplanationSchema.parse({ conceptId: "", explanation: "" })).toThrow();
  });

  it("returns a validated explanation with child concepts", async () => {
    const tutor = new MockTutorAgent();
    const explanation = await tutor.explainConcept({
      userId: "user_demo",
      concept: {
        id: "concept_attention",
        name: "Attention",
        description: "Token weighting.",
        sourceSpans: []
      }
    });

    expect(explanation.explanation).toContain("Attention");
    expect(explanation.childConcepts.length).toBeGreaterThan(0);
  });
});
```

Write `src/modules/review-system/__tests__/reviewSystem.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { MockReviewGenerator } from "../mockReviewGenerator";

describe("review system", () => {
  it("generates cards for unknown and needs-review concepts", async () => {
    const generator = new MockReviewGenerator();
    const cards = await generator.generate({
      concepts: [
        {
          id: "concept_attention",
          name: "Attention",
          description: "Token weighting.",
          sourceSpans: []
        },
        {
          id: "concept_embedding",
          name: "Embedding",
          description: "Vector representation.",
          sourceSpans: []
        }
      ],
      states: [
        {
          userId: "user_demo",
          conceptId: "concept_attention",
          state: "unknown",
          updatedAt: new Date().toISOString()
        },
        {
          userId: "user_demo",
          conceptId: "concept_embedding",
          state: "known",
          updatedAt: new Date().toISOString()
        }
      ]
    });

    expect(cards).toHaveLength(1);
    expect(cards[0]?.conceptId).toBe("concept_attention");
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm run test -- src/modules/tutor-agent/__tests__/tutorAgent.test.ts src/modules/review-system/__tests__/reviewSystem.test.ts
```

Expected: FAIL because tutor and review files do not exist.

- [ ] **Step 3: Implement tutor module**

Write `src/modules/tutor-agent/schemas.ts`:

```ts
import { z } from "zod";
import { conceptSchema } from "@/modules/concept-extraction/schemas";

export const tutorExplanationInputSchema = z.object({
  userId: z.string().min(1),
  concept: conceptSchema
});

export const tutorExplanationSchema = z.object({
  conceptId: z.string().min(1),
  title: z.string().min(1),
  explanation: z.string().min(1),
  examples: z.array(z.string().min(1)),
  formulas: z.array(z.string().min(1)),
  childConcepts: z.array(conceptSchema)
});
```

Write `src/modules/tutor-agent/types.ts`:

```ts
import type { z } from "zod";
import type { tutorExplanationInputSchema, tutorExplanationSchema } from "./schemas";

export type TutorExplanationInput = z.infer<typeof tutorExplanationInputSchema>;
export type TutorExplanation = z.infer<typeof tutorExplanationSchema>;
```

Write `src/modules/tutor-agent/service.ts`:

```ts
import type { TutorExplanation, TutorExplanationInput } from "./types";

export interface TutorAgent {
  explainConcept(input: TutorExplanationInput): Promise<TutorExplanation>;
}
```

Write `src/modules/tutor-agent/mockTutorAgent.ts`:

```ts
import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { tutorExplanationInputSchema, tutorExplanationSchema } from "./schemas";
import type { TutorAgent } from "./service";
import type { TutorExplanation, TutorExplanationInput } from "./types";

export class MockTutorAgent implements TutorAgent {
  async explainConcept(input: TutorExplanationInput): Promise<TutorExplanation> {
    const parsed = parseOrThrow(tutorExplanationInputSchema, input);
    const childConcepts = [
      {
        id: makeId("concept"),
        name: "Softmax",
        description: "A function that turns raw scores into a probability distribution.",
        sourceSpans: []
      },
      {
        id: makeId("concept"),
        name: "Vector Representation",
        description: "A numeric encoding that lets models compare objects mathematically.",
        sourceSpans: []
      }
    ];

    return parseOrThrow(tutorExplanationSchema, {
      conceptId: parsed.concept.id,
      title: parsed.concept.name,
      explanation: `${parsed.concept.name} is a prerequisite concept because it explains how a model connects the paper's method to mathematical operations. In this mock explanation, it depends on softmax and vector representation.`,
      examples: [
        `A paper may use ${parsed.concept.name} to connect input tokens to relevant context.`
      ],
      formulas: parsed.concept.name === "Attention" ? ["softmax(QK^T / sqrt(d_k))V"] : [],
      childConcepts
    });
  }
}
```

- [ ] **Step 4: Implement review, processing-jobs, and llm modules**

Write `src/modules/review-system/schemas.ts`:

```ts
import { z } from "zod";
import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { userConceptStateSchema } from "@/modules/user-knowledge/schemas";

export const reviewCardTypeSchema = z.enum([
  "definition",
  "paper_context",
  "formula",
  "comparison",
  "prerequisite",
  "application"
]);

export const reviewCardSchema = z.object({
  id: z.string().min(1),
  conceptId: z.string().min(1),
  type: reviewCardTypeSchema,
  prompt: z.string().min(1),
  answer: z.string().min(1),
  dueAt: z.string().datetime().nullable()
});

export const reviewGenerationInputSchema = z.object({
  concepts: z.array(conceptSchema),
  states: z.array(userConceptStateSchema)
});
```

Write `src/modules/review-system/types.ts`:

```ts
import type { z } from "zod";
import type {
  reviewCardSchema,
  reviewCardTypeSchema,
  reviewGenerationInputSchema
} from "./schemas";

export type ReviewCardType = z.infer<typeof reviewCardTypeSchema>;
export type ReviewCard = z.infer<typeof reviewCardSchema>;
export type ReviewGenerationInput = z.infer<typeof reviewGenerationInputSchema>;
```

Write `src/modules/review-system/service.ts`:

```ts
import type { ReviewCard, ReviewGenerationInput } from "./types";

export interface ReviewGenerator {
  generate(input: ReviewGenerationInput): Promise<ReviewCard[]>;
}
```

Write `src/modules/review-system/mockReviewGenerator.ts`:

```ts
import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { reviewCardSchema, reviewGenerationInputSchema } from "./schemas";
import type { ReviewGenerator } from "./service";
import type { ReviewCard, ReviewGenerationInput } from "./types";

const reviewableStates = new Set(["unknown", "partially_known", "needs_review"]);

export class MockReviewGenerator implements ReviewGenerator {
  async generate(input: ReviewGenerationInput): Promise<ReviewCard[]> {
    const parsed = parseOrThrow(reviewGenerationInputSchema, input);
    const statesByConceptId = new Map(parsed.states.map((state) => [state.conceptId, state]));

    return parsed.concepts
      .filter((concept) =>
        reviewableStates.has(statesByConceptId.get(concept.id)?.state ?? "unknown")
      )
      .map((concept) =>
        parseOrThrow(reviewCardSchema, {
          id: makeId("card"),
          conceptId: concept.id,
          type: "definition",
          prompt: `Explain ${concept.name} in your own words.`,
          answer: concept.description,
          dueAt: null
        })
      );
  }
}
```

Write `src/modules/processing-jobs/schemas.ts`:

```ts
import { z } from "zod";

export const processingJobStateSchema = z.enum(["queued", "processing", "completed", "failed"]);

export const processingJobSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("paper_ingestion"),
  state: processingJobStateSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  errorMessage: z.string().optional()
});
```

Write `src/modules/processing-jobs/types.ts`:

```ts
import type { z } from "zod";
import type { processingJobSchema, processingJobStateSchema } from "./schemas";

export type ProcessingJobState = z.infer<typeof processingJobStateSchema>;
export type ProcessingJob = z.infer<typeof processingJobSchema>;
```

Write `src/modules/processing-jobs/service.ts`:

```ts
import type { ProcessingJob, ProcessingJobState } from "./types";

export interface ProcessingJobRepository {
  create(kind: ProcessingJob["kind"]): Promise<ProcessingJob>;
  updateState(id: string, state: ProcessingJobState, errorMessage?: string): Promise<ProcessingJob>;
  get(id: string): Promise<ProcessingJob | null>;
}
```

Write `src/modules/processing-jobs/inMemoryProcessingJobRepository.ts`:

```ts
import { makeId } from "@/modules/shared/ids";
import { parseOrThrow } from "@/modules/shared/validation";
import { processingJobSchema } from "./schemas";
import type { ProcessingJobRepository } from "./service";
import type { ProcessingJob, ProcessingJobState } from "./types";

export class InMemoryProcessingJobRepository implements ProcessingJobRepository {
  private readonly jobs = new Map<string, ProcessingJob>();

  async create(kind: ProcessingJob["kind"]): Promise<ProcessingJob> {
    const now = new Date().toISOString();
    const job = parseOrThrow(processingJobSchema, {
      id: makeId("job"),
      kind,
      state: "queued",
      createdAt: now,
      updatedAt: now
    });
    this.jobs.set(job.id, job);
    return job;
  }

  async updateState(
    id: string,
    state: ProcessingJobState,
    errorMessage?: string
  ): Promise<ProcessingJob> {
    const current = this.jobs.get(id);
    if (!current) {
      throw new Error(`Processing job not found: ${id}`);
    }
    const updated = parseOrThrow(processingJobSchema, {
      ...current,
      state,
      updatedAt: new Date().toISOString(),
      errorMessage
    });
    this.jobs.set(id, updated);
    return updated;
  }

  async get(id: string): Promise<ProcessingJob | null> {
    return this.jobs.get(id) ?? null;
  }
}
```

Write `src/modules/llm/schemas.ts`:

```ts
import { z } from "zod";

export const textGenerationInputSchema = z.object({
  prompt: z.string().min(1)
});

export const structuredGenerationInputSchema = z.object({
  prompt: z.string().min(1),
  schemaName: z.string().min(1),
  value: z.unknown()
});
```

Write `src/modules/llm/types.ts`:

```ts
import type { z } from "zod";
import type { structuredGenerationInputSchema, textGenerationInputSchema } from "./schemas";

export type TextGenerationInput = z.infer<typeof textGenerationInputSchema>;
export type StructuredGenerationInput<T> = z.infer<typeof structuredGenerationInputSchema> & {
  schema: z.ZodSchema<T>;
};
```

Write `src/modules/llm/provider.ts`:

```ts
import type { StructuredGenerationInput, TextGenerationInput } from "./types";

export interface LLMProvider {
  generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T>;
  generateText(input: TextGenerationInput): Promise<string>;
}
```

Write `src/modules/llm/mockProvider.ts`:

```ts
import { parseOrThrow } from "@/modules/shared/validation";
import type { LLMProvider } from "./provider";
import { textGenerationInputSchema } from "./schemas";
import type { StructuredGenerationInput, TextGenerationInput } from "./types";

export class MockLLMProvider implements LLMProvider {
  async generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T> {
    return parseOrThrow(input.schema, input.value);
  }

  async generateText(input: TextGenerationInput): Promise<string> {
    const parsed = parseOrThrow(textGenerationInputSchema, input);
    return `Mock response for: ${parsed.prompt}`;
  }
}
```

- [ ] **Step 5: Run tests to verify pass**

Run:

```bash
npm run test -- src/modules/tutor-agent/__tests__/tutorAgent.test.ts src/modules/review-system/__tests__/reviewSystem.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

Run:

```bash
git add src/modules/tutor-agent src/modules/review-system src/modules/processing-jobs src/modules/llm
git commit -m "feat: add tutor review job and llm abstractions"
```

---

### Task 7: Server Wiring and Use Cases

**Files:**

- Create: `src/server/repositories.ts`
- Create: `src/server/use-cases/ingestPaperText.ts`
- Create: `src/server/use-cases/extractConceptsForPaper.ts`
- Create: `src/server/use-cases/explainUnfamiliarConcept.ts`
- Create: `src/server/use-cases/updateUserConceptFamiliarity.ts`
- Create: `src/server/use-cases/generateReviewCards.ts`

**Interfaces:**

- Consumes all module interfaces from Tasks 3-6.
- Produces: `repositories` singleton for Phase 0 in-memory dependencies.
- Produces use-case functions called by API routes.

- [ ] **Step 1: Write server dependency wiring**

Write `src/server/repositories.ts`:

```ts
import { MockConceptExtractor } from "@/modules/concept-extraction/mockConceptExtractor";
import { InMemoryConceptGraphRepository } from "@/modules/concept-graph/inMemoryConceptGraphRepository";
import { MockRawTextIngestionService } from "@/modules/paper-ingestion/mockRawTextIngestionService";
import { InMemoryProcessingJobRepository } from "@/modules/processing-jobs/inMemoryProcessingJobRepository";
import { MockReviewGenerator } from "@/modules/review-system/mockReviewGenerator";
import { MockTutorAgent } from "@/modules/tutor-agent/mockTutorAgent";
import { InMemoryUserKnowledgeRepository } from "@/modules/user-knowledge/inMemoryUserKnowledgeRepository";

export const repositories = {
  ingestionService: new MockRawTextIngestionService(),
  conceptExtractor: new MockConceptExtractor(),
  conceptGraph: new InMemoryConceptGraphRepository(),
  userKnowledge: new InMemoryUserKnowledgeRepository(),
  tutorAgent: new MockTutorAgent(),
  reviewGenerator: new MockReviewGenerator(),
  processingJobs: new InMemoryProcessingJobRepository()
};
```

- [ ] **Step 2: Write use-case files**

Write `src/server/use-cases/ingestPaperText.ts`:

```ts
import { repositories } from "../repositories";

export async function ingestPaperText(input: { text: string }) {
  const job = await repositories.processingJobs.create("paper_ingestion");
  await repositories.processingJobs.updateState(job.id, "processing");
  try {
    const paper = await repositories.ingestionService.ingest({
      kind: "raw_text",
      text: input.text
    });
    const completedJob = await repositories.processingJobs.updateState(job.id, "completed");
    return { paper, job: completedJob };
  } catch (error) {
    await repositories.processingJobs.updateState(
      job.id,
      "failed",
      error instanceof Error ? error.message : "Unknown ingestion error"
    );
    throw error;
  }
}
```

Write `src/server/use-cases/extractConceptsForPaper.ts`:

```ts
import type { PaperStructure } from "@/modules/paper-structure/types";
import { repositories } from "../repositories";

export async function extractConceptsForPaper(input: { userId: string; paper: PaperStructure }) {
  for (const section of input.paper.sections) {
    const extraction = await repositories.conceptExtractor.extractFromPaperSection({
      paperId: input.paper.id,
      sectionId: section.id,
      sectionTitle: section.title,
      text: section.paragraphs.join("\n\n")
    });
    await repositories.conceptGraph.addConcepts(extraction.concepts);
    await repositories.conceptGraph.addRelations(extraction.relations);
  }

  const concepts = await repositories.conceptGraph.listConcepts();
  const states = await Promise.all(
    concepts.map(async (concept) => ({
      concept,
      state: await repositories.userKnowledge.getConceptState(input.userId, concept.id)
    }))
  );

  return { concepts: states };
}
```

Write `src/server/use-cases/updateUserConceptFamiliarity.ts`:

```ts
import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";
import { repositories } from "../repositories";

export async function updateUserConceptFamiliarity(input: {
  userId: string;
  conceptId: string;
  state: UserConceptFamiliarity;
}) {
  const state = await repositories.userKnowledge.setConceptState(input);
  return { state };
}
```

Write `src/server/use-cases/explainUnfamiliarConcept.ts`:

```ts
import type { Concept } from "@/modules/concept-extraction/types";
import { makeId } from "@/modules/shared/ids";
import { repositories } from "../repositories";

export async function explainUnfamiliarConcept(input: { userId: string; concept: Concept }) {
  const explanation = await repositories.tutorAgent.explainConcept({
    userId: input.userId,
    concept: input.concept
  });

  await repositories.conceptGraph.addConcepts(explanation.childConcepts);
  await repositories.conceptGraph.addRelations(
    explanation.childConcepts.map((childConcept) => ({
      id: makeId("relation"),
      fromConceptId: childConcept.id,
      toConceptId: input.concept.id,
      type: "CHILD_CONCEPT_OF"
    }))
  );

  const childConcepts = await Promise.all(
    explanation.childConcepts.map(async (concept) => ({
      concept,
      state: await repositories.userKnowledge.getConceptState(input.userId, concept.id)
    }))
  );

  return { explanation, childConcepts };
}
```

Write `src/server/use-cases/generateReviewCards.ts`:

```ts
import { repositories } from "../repositories";

export async function generateReviewCards(input: { userId: string }) {
  const concepts = await repositories.conceptGraph.listConcepts();
  const states = await repositories.userKnowledge.listConceptStates(input.userId);
  const cards = await repositories.reviewGenerator.generate({ concepts, states });
  return { cards };
}
```

- [ ] **Step 3: Verify server code**

Run:

```bash
npm run typecheck
npm run test
```

Expected: PASS.

- [ ] **Step 4: Commit**

Run:

```bash
git add src/server
git commit -m "feat: add PaperLadder use cases"
```

---

### Task 8: API Routes

**Files:**

- Create: `src/app/api/papers/route.ts`
- Create: `src/app/api/concepts/extract/route.ts`
- Create: `src/app/api/concepts/state/route.ts`
- Create: `src/app/api/tutor/explain/route.ts`
- Create: `src/app/api/review/route.ts`

**Interfaces:**

- Consumes use-cases from Task 7.
- Produces JSON API routes for the UI.
- Uses fixed `demo-user` user ID.

- [ ] **Step 1: Write API routes**

Write `src/app/api/papers/route.ts`:

```ts
import { NextResponse } from "next/server";
import { ingestPaperText } from "@/server/use-cases/ingestPaperText";
import { paperIngestionInputSchema } from "@/modules/paper-ingestion/schemas";

export async function POST(request: Request) {
  const body = (await request.json()) as { text?: unknown };
  const input = paperIngestionInputSchema.parse({ kind: "raw_text", text: body.text });
  const result = await ingestPaperText({ text: input.text });
  return NextResponse.json(result);
}
```

Write `src/app/api/concepts/extract/route.ts`:

```ts
import { NextResponse } from "next/server";
import { paperStructureSchema } from "@/modules/paper-structure/schemas";
import { extractConceptsForPaper } from "@/server/use-cases/extractConceptsForPaper";

const demoUserId = "user_demo";

export async function POST(request: Request) {
  const body = (await request.json()) as { paper?: unknown };
  const paper = paperStructureSchema.parse(body.paper);
  const result = await extractConceptsForPaper({ userId: demoUserId, paper });
  return NextResponse.json(result);
}
```

Write `src/app/api/concepts/state/route.ts`:

```ts
import { NextResponse } from "next/server";
import { userConceptFamiliaritySchema } from "@/modules/user-knowledge/schemas";
import { updateUserConceptFamiliarity } from "@/server/use-cases/updateUserConceptFamiliarity";

const demoUserId = "user_demo";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    conceptId?: string;
    state?: unknown;
  };
  const state = userConceptFamiliaritySchema.parse(body.state);
  const result = await updateUserConceptFamiliarity({
    userId: demoUserId,
    conceptId: String(body.conceptId ?? ""),
    state
  });
  return NextResponse.json(result);
}
```

Write `src/app/api/tutor/explain/route.ts`:

```ts
import { NextResponse } from "next/server";
import { conceptSchema } from "@/modules/concept-extraction/schemas";
import { explainUnfamiliarConcept } from "@/server/use-cases/explainUnfamiliarConcept";

const demoUserId = "user_demo";

export async function POST(request: Request) {
  const body = (await request.json()) as { concept?: unknown };
  const concept = conceptSchema.parse(body.concept);
  const result = await explainUnfamiliarConcept({ userId: demoUserId, concept });
  return NextResponse.json(result);
}
```

Write `src/app/api/review/route.ts`:

```ts
import { NextResponse } from "next/server";
import { generateReviewCards } from "@/server/use-cases/generateReviewCards";

const demoUserId = "user_demo";

export async function POST() {
  const result = await generateReviewCards({ userId: demoUserId });
  return NextResponse.json(result);
}
```

- [ ] **Step 2: Verify route typecheck**

Run:

```bash
npm run typecheck
```

Expected: PASS.

- [ ] **Step 3: Commit**

Run:

```bash
git add src/app/api
git commit -m "feat: add PaperLadder API routes"
```

---

### Task 9: Interactive UI Components and Page Integration

**Files:**

- Create: `src/components/PaperInput.tsx`
- Create: `src/components/ConceptList.tsx`
- Create: `src/components/ConceptCard.tsx`
- Create: `src/components/TutorPanel.tsx`
- Create: `src/components/ReviewPreview.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/globals.css`

**Interfaces:**

- Consumes API routes from Task 8.
- Produces a working browser loop: paste text, extract concepts, mark state, explain unfamiliar concept, show child concepts, preview review cards.

- [ ] **Step 1: Write UI component files**

Write `src/components/PaperInput.tsx`:

```tsx
"use client";

export function PaperInput({
  value,
  isBusy,
  onChange,
  onSubmit
}: {
  value: string;
  isBusy: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <section className="panel input-panel">
      <div className="panel-heading">
        <p className="eyebrow">Input</p>
        <h2>Paper text</h2>
      </div>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Paper text"
      />
      <button className="primary-button" type="button" disabled={isBusy} onClick={onSubmit}>
        {isBusy ? "Processing" : "Build ladder"}
      </button>
    </section>
  );
}
```

Write `src/components/ConceptCard.tsx`:

```tsx
"use client";

import type { Concept } from "@/modules/concept-extraction/types";
import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";

export interface ConceptWithState {
  concept: Concept;
  state: { state: UserConceptFamiliarity } | null;
}

export function ConceptCard({
  item,
  childItems,
  onStateChange,
  onExplain
}: {
  item: ConceptWithState;
  childItems: ConceptWithState[];
  onStateChange: (conceptId: string, state: UserConceptFamiliarity) => void;
  onExplain: (concept: Concept) => void;
}) {
  const currentState = item.state?.state ?? "seen";

  return (
    <article className="concept-card">
      <div>
        <h3>{item.concept.name}</h3>
        <p>{item.concept.description}</p>
      </div>
      <div className="concept-actions">
        <select
          value={currentState}
          onChange={(event) =>
            onStateChange(item.concept.id, event.target.value as UserConceptFamiliarity)
          }
        >
          <option value="unknown">Unknown</option>
          <option value="seen">Seen</option>
          <option value="partially_known">Partially known</option>
          <option value="known">Known</option>
          <option value="mastered">Mastered</option>
          <option value="needs_review">Needs review</option>
        </select>
        <button type="button" onClick={() => onExplain(item.concept)}>
          Explain
        </button>
      </div>
      {childItems.length > 0 ? (
        <div className="child-concepts">
          {childItems.map((child) => (
            <ConceptCard
              key={child.concept.id}
              item={child}
              childItems={[]}
              onStateChange={onStateChange}
              onExplain={onExplain}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}
```

Write `src/components/ConceptList.tsx`:

```tsx
"use client";

import type { Concept } from "@/modules/concept-extraction/types";
import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";
import { ConceptCard, type ConceptWithState } from "./ConceptCard";

export function ConceptList({
  concepts,
  childConceptsByParentId,
  onStateChange,
  onExplain
}: {
  concepts: ConceptWithState[];
  childConceptsByParentId: Record<string, ConceptWithState[]>;
  onStateChange: (conceptId: string, state: UserConceptFamiliarity) => void;
  onExplain: (concept: Concept) => void;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <p className="eyebrow">Concepts</p>
        <h2>Prerequisite ladder</h2>
      </div>
      <div className="concept-list">
        {concepts.map((item) => (
          <ConceptCard
            key={item.concept.id}
            item={item}
            childItems={childConceptsByParentId[item.concept.id] ?? []}
            onStateChange={onStateChange}
            onExplain={onExplain}
          />
        ))}
      </div>
    </section>
  );
}
```

Write `src/components/TutorPanel.tsx`:

```tsx
"use client";

import type { TutorExplanation } from "@/modules/tutor-agent/types";

export function TutorPanel({ explanation }: { explanation: TutorExplanation | null }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <p className="eyebrow">Tutor</p>
        <h2>Explanation</h2>
      </div>
      {explanation ? (
        <div className="tutor-body">
          <h3>{explanation.title}</h3>
          <p>{explanation.explanation}</p>
          {explanation.examples.length > 0 ? (
            <ul>
              {explanation.examples.map((example) => (
                <li key={example}>{example}</li>
              ))}
            </ul>
          ) : null}
          {explanation.formulas.length > 0 ? (
            <div className="formula-list">
              {explanation.formulas.map((formula) => (
                <code key={formula}>{formula}</code>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <p className="muted">Select Explain on a concept to see a targeted mock explanation.</p>
      )}
    </section>
  );
}
```

Write `src/components/ReviewPreview.tsx`:

```tsx
"use client";

import type { ReviewCard } from "@/modules/review-system/types";

export function ReviewPreview({
  cards,
  onGenerate
}: {
  cards: ReviewCard[];
  onGenerate: () => void;
}) {
  return (
    <section className="panel">
      <div className="panel-heading horizontal">
        <div>
          <p className="eyebrow">Review</p>
          <h2>Cards</h2>
        </div>
        <button type="button" onClick={onGenerate}>
          Refresh
        </button>
      </div>
      <div className="review-list">
        {cards.length === 0 ? <p className="muted">No review cards yet.</p> : null}
        {cards.map((card) => (
          <article key={card.id} className="review-card">
            <p>{card.prompt}</p>
            <span>{card.type}</span>
          </article>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Integrate page**

Replace `src/app/page.tsx` with:

```tsx
"use client";

import { useState } from "react";
import { ConceptList } from "@/components/ConceptList";
import type { ConceptWithState } from "@/components/ConceptCard";
import { PaperInput } from "@/components/PaperInput";
import { ReviewPreview } from "@/components/ReviewPreview";
import { TutorPanel } from "@/components/TutorPanel";
import type { Concept } from "@/modules/concept-extraction/types";
import type { PaperStructure } from "@/modules/paper-structure/types";
import type { ReviewCard } from "@/modules/review-system/types";
import type { TutorExplanation } from "@/modules/tutor-agent/types";
import type { UserConceptFamiliarity } from "@/modules/user-knowledge/types";

const starterText =
  "Abstract\n\nWe study transformer attention for retrieval augmented generation.\n\nMethod\n\nThe model uses embeddings, cosine similarity, and a cross entropy objective.";

export default function HomePage() {
  const [paperText, setPaperText] = useState(starterText);
  const [paper, setPaper] = useState<PaperStructure | null>(null);
  const [concepts, setConcepts] = useState<ConceptWithState[]>([]);
  const [childConceptsByParentId, setChildConceptsByParentId] = useState<
    Record<string, ConceptWithState[]>
  >({});
  const [explanation, setExplanation] = useState<TutorExplanation | null>(null);
  const [reviewCards, setReviewCards] = useState<ReviewCard[]>([]);
  const [isBusy, setIsBusy] = useState(false);

  async function buildLadder() {
    setIsBusy(true);
    try {
      const paperResponse = await fetch("/api/papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: paperText })
      });
      const paperResult = (await paperResponse.json()) as { paper: PaperStructure };
      setPaper(paperResult.paper);

      const conceptsResponse = await fetch("/api/concepts/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paper: paperResult.paper })
      });
      const conceptsResult = (await conceptsResponse.json()) as { concepts: ConceptWithState[] };
      setConcepts(conceptsResult.concepts);
    } finally {
      setIsBusy(false);
    }
  }

  async function updateState(conceptId: string, state: UserConceptFamiliarity) {
    const response = await fetch("/api/concepts/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conceptId, state })
    });
    const result = (await response.json()) as { state: { state: UserConceptFamiliarity } };

    setConcepts((items) =>
      items.map((item) => (item.concept.id === conceptId ? { ...item, state: result.state } : item))
    );
    setChildConceptsByParentId((groups) =>
      Object.fromEntries(
        Object.entries(groups).map(([parentId, children]) => [
          parentId,
          children.map((item) =>
            item.concept.id === conceptId ? { ...item, state: result.state } : item
          )
        ])
      )
    );
  }

  async function explainConcept(concept: Concept) {
    const response = await fetch("/api/tutor/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ concept })
    });
    const result = (await response.json()) as {
      explanation: TutorExplanation;
      childConcepts: ConceptWithState[];
    };
    setExplanation(result.explanation);
    setChildConceptsByParentId((groups) => ({
      ...groups,
      [concept.id]: result.childConcepts
    }));
  }

  async function generateReview() {
    const response = await fetch("/api/review", { method: "POST" });
    const result = (await response.json()) as { cards: ReviewCard[] };
    setReviewCards(result.cards);
  }

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="hero">
          <p className="eyebrow">PaperLadder Phase 0</p>
          <h1>Turn a paper into a prerequisite ladder.</h1>
          <p className="lede">
            Paste research text, extract mock concepts, mark what you know, and drill into what
            blocks understanding.
          </p>
        </header>

        <div className="grid">
          <PaperInput
            value={paperText}
            isBusy={isBusy}
            onChange={setPaperText}
            onSubmit={buildLadder}
          />
          <ConceptList
            concepts={concepts}
            childConceptsByParentId={childConceptsByParentId}
            onStateChange={updateState}
            onExplain={explainConcept}
          />
          <TutorPanel explanation={explanation} />
          <ReviewPreview cards={reviewCards} onGenerate={generateReview} />
        </div>

        {paper ? <p className="paper-status">Loaded: {paper.title}</p> : null}
      </section>
    </main>
  );
}
```

- [ ] **Step 3: Extend CSS**

Append to `src/app/globals.css`:

```css
.hero {
  margin-bottom: 28px;
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.panel {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  padding: 18px;
}

.panel-heading {
  margin-bottom: 14px;
}

.panel-heading.horizontal {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.panel h2,
.panel h3 {
  margin: 0;
}

.panel p {
  line-height: 1.55;
}

textarea {
  min-height: 260px;
  width: 100%;
  resize: vertical;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  color: var(--foreground);
}

button,
select {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #ffffff;
  color: var(--foreground);
  padding: 8px 10px;
}

.primary-button {
  width: 100%;
  margin-top: 12px;
  border-color: var(--accent);
  background: var(--accent);
  color: #ffffff;
  font-weight: 700;
}

.primary-button:disabled {
  opacity: 0.65;
}

.concept-list,
.review-list {
  display: grid;
  gap: 12px;
}

.concept-card,
.review-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 14px;
}

.concept-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.child-concepts {
  margin-top: 12px;
  padding-left: 14px;
  border-left: 3px solid var(--accent);
  display: grid;
  gap: 10px;
}

.muted,
.paper-status {
  color: var(--muted);
}

.formula-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

code {
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #f9fafb;
  padding: 4px 6px;
}

@media (max-width: 860px) {
  .app-shell {
    padding: 18px;
  }

  .grid {
    grid-template-columns: 1fr;
  }

  h1 {
    font-size: 2rem;
  }
}
```

- [ ] **Step 4: Verify UI build**

Run:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Expected: PASS.

- [ ] **Step 5: Commit**

Run:

```bash
git add src/components src/app/page.tsx src/app/globals.css
git commit -m "feat: build PaperLadder phase zero UI"
```

---

### Task 10: Documentation and Final Verification

**Files:**

- Create: `docs/ARCHITECTURE.md`
- Create: `docs/ARCHITECTURE_RULES.md`
- Create: `docs/DEVELOPMENT.md`
- Create: `docs/ROADMAP.md`
- Create: `docs/FUTURE_PYTHON_WORKER.md`

**Interfaces:**

- Produces project documentation required by the Phase 0 spec.
- Produces final verification evidence.

- [ ] **Step 1: Write documentation files**

Write `docs/ARCHITECTURE.md`:

````md
# PaperLadder Architecture

PaperLadder Phase 0 is a single Next.js app at the repository root.

The dependency direction is:

```text
React UI -> API routes/use-cases -> modules/services/repositories -> mock providers
```
````

`src/app` owns pages and API routes. `src/components` owns presentational React components. `src/modules` owns domain types, schemas, service interfaces, and in-memory implementations. `src/server/use-cases` owns product workflows.

The core loop is raw text ingestion, mock paper structure creation, mock concept extraction, user familiarity updates, mock tutor explanation, child concept creation, and review card preview.

````

Write `docs/ARCHITECTURE_RULES.md`:

```md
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
````

Write `docs/DEVELOPMENT.md`:

````md
# Development

Install dependencies:

```bash
npm install
```
````

Start the app:

```bash
npm run dev
```

Run checks:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

Format code:

```bash
npm run format
```

````

Write `docs/ROADMAP.md`:

```md
# Roadmap

## Phase 0

Build the mock full-stack loop with clear module boundaries, in-memory repositories, Zod validation, and tests.

## Phase 1

Add durable persistence with PostgreSQL behind repository interfaces. Keep UI and use-case contracts stable.

## Phase 2

Introduce a Python worker for PDF parsing, NLP, embeddings, and heavier AI pipelines through the processing job boundary.

## Phase 3

Add real LLM-backed concept extraction and tutoring through the `llm` abstraction or worker API.

## Phase 4

Add review scheduling, authentication, multi-user persistence, and cross-paper knowledge reuse.
````

Write `docs/FUTURE_PYTHON_WORKER.md`:

````md
# Future Python Worker

Phase 0 keeps paper ingestion, concept extraction, and tutoring behind TypeScript interfaces.

A future worker can plug in through this flow:

```text
User submits paper
-> TypeScript API creates ProcessingJob
-> queue dispatches job to Python worker
-> Python parses PDF, chunks text, extracts concepts, creates embeddings
-> worker writes results to PostgreSQL or returns typed results
-> TypeScript API serves structured data to the UI
```
````

The UI should not know whether results came from mock TypeScript, a TypeScript LLM provider, or a Python worker.

The worker boundary should preserve the existing domain shapes: `PaperStructure`, `ConceptExtractionResult`, `TutorExplanation`, and `ProcessingJob`.

````

- [ ] **Step 2: Run final verification**

Run:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
````

Expected: all commands PASS.

- [ ] **Step 3: Start dev server for manual verification**

Run:

```bash
npm run dev
```

Expected: local Next.js server starts and prints a localhost URL, usually `http://localhost:3000`.

Open the app and manually verify:

- The first screen is the PaperLadder working loop.
- The default text can build a ladder.
- Concepts appear.
- Familiarity controls update a concept.
- Explain shows a tutor explanation.
- Child concepts appear under the parent.
- Review cards can be generated.

- [ ] **Step 4: Commit**

Run:

```bash
git add docs/ARCHITECTURE.md docs/ARCHITECTURE_RULES.md docs/DEVELOPMENT.md docs/ROADMAP.md docs/FUTURE_PYTHON_WORKER.md
git commit -m "docs: add PaperLadder architecture guides"
```

---

## Self-Review Notes

Spec coverage:

- Single root Next.js app: Task 1.
- Strict TypeScript, ESLint, Prettier, Vitest: Task 1.
- Zod schemas for required domain objects: Tasks 2-6.
- Mock raw-text ingestion: Task 3.
- Mock concept extraction: Task 4.
- Concept graph and recursive child concepts: Task 4 and Task 7.
- User knowledge state: Task 5 and Task 7.
- Mock tutor explanation: Task 6 and Task 7.
- Review card preview: Task 6, Task 7, and Task 9.
- Processing jobs: Task 6 and Task 7.
- LLM abstraction: Task 6.
- Thin API routes: Task 8.
- Minimal usable UI: Task 9.
- Required docs: Task 10.

Type consistency:

- Concept shapes are defined in `concept-extraction` and re-exported for `concept-graph`.
- `ConceptWithState` is defined by the UI card component and used by the page and concept list.
- Use-cases accept explicit `userId`; API routes pass `user_demo`.
- Review generation consumes `Concept[]` and `UserConceptState[]`.

Execution note:

- Use Task 1 before all source tasks because package and TypeScript configuration are prerequisites.
- Run each task's verification commands before committing that task.
- Use the dependency versions specified in Task 1 unless an install command fails; if that happens, record the npm error before changing versions.
