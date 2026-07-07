import { parseOrThrow } from "@/modules/shared/validation";
import type { LLMProvider } from "./provider";
import { structuredGenerationInputSchema, textGenerationInputSchema } from "./schemas";
import type { StructuredGenerationInput, TextGenerationInput } from "./types";

export class MockLLMProvider implements LLMProvider {
  async generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T> {
    const parsed = parseOrThrow(structuredGenerationInputSchema, input);
    return parseOrThrow(input.schema, parsed.value);
  }

  async generateText(input: TextGenerationInput): Promise<string> {
    const parsed = parseOrThrow(textGenerationInputSchema, input);
    return `Mock response for: ${parsed.prompt}`;
  }
}
