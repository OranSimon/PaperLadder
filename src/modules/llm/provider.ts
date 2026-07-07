import type { StructuredGenerationInput, TextGenerationInput } from "./types";

export interface LLMProvider {
  generateStructured<T>(input: StructuredGenerationInput<T>): Promise<T>;
  generateText(input: TextGenerationInput): Promise<string>;
}
