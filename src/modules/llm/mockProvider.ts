import type { z } from "zod";
import { LLMProviderError, type LLMProviderIssue } from "./errors";
import type { StructuredGenerationProvider } from "./provider";
import { structuredGenerationRequestSchema } from "./schemas";
import type { StructuredGenerationRequest, StructuredGenerationResult } from "./types";

type MockResolverRequest = Omit<StructuredGenerationRequest<unknown>, "schema"> & {
  schema: z.ZodTypeAny;
};

export type MockStructuredResolver = (request: MockResolverRequest) => unknown | Promise<unknown>;

function toSafeIssues(issues: z.ZodIssue[]): LLMProviderIssue[] {
  return issues.map((issue) => ({
    path:
      issue.path.length === 0
        ? "$"
        : issue.path
            .map((segment) => (typeof segment === "number" ? String(segment) : "*"))
            .join("."),
    message: "Value failed schema validation."
  }));
}

export class MockLLMProvider implements StructuredGenerationProvider {
  readonly name = "mock";

  constructor(
    readonly model: string,
    private readonly resolver: MockStructuredResolver
  ) {}

  async generateStructured<T>(
    request: StructuredGenerationRequest<T>
  ): Promise<StructuredGenerationResult<T>> {
    const startedAt = Date.now();
    const parsedRequest = structuredGenerationRequestSchema.safeParse(request);
    if (!parsedRequest.success) {
      throw new LLMProviderError(
        "SCHEMA_VALIDATION",
        "Structured generation request failed validation.",
        false,
        toSafeIssues(parsedRequest.error.issues)
      );
    }

    const fixture = await this.resolver(parsedRequest.data);
    const parsedFixture = request.schema.safeParse(fixture);
    if (!parsedFixture.success) {
      throw new LLMProviderError(
        "SCHEMA_VALIDATION",
        "Mock structured response failed schema validation.",
        false,
        toSafeIssues(parsedFixture.error.issues)
      );
    }

    return {
      output: parsedFixture.data,
      provider: this.name,
      model: this.model,
      durationMs: Date.now() - startedAt
    };
  }
}
