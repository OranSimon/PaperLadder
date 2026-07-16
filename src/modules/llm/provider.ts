import type { StructuredGenerationRequest, StructuredGenerationResult } from "./types";

export interface StructuredGenerationProvider {
  readonly name: string;
  readonly model: string;
  generateStructured<T>(
    request: StructuredGenerationRequest<T>
  ): Promise<StructuredGenerationResult<T>>;
}
