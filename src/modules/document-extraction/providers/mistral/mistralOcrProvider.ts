import { DocumentExtractionError } from "../../errors";
import { extractedDocumentSchema } from "../../schemas";
import type {
  DocumentExtractionProvider,
  DocumentExtractionSource,
  ExtractedDocument
} from "../../types";
import type { MistralOcrConfig } from "./mistralOcrConfig";
import { mapMistralOcrResponse } from "./mistralOcrResponseMapper";
import { MistralOcrHttpTransport, type MistralOcrTransport } from "./mistralOcrTransport";

export interface MistralOcrProviderDependencies {
  transport?: MistralOcrTransport;
  now?: () => number;
}

export class MistralOcrProvider implements DocumentExtractionProvider {
  readonly name = "mistral";
  readonly model: string;

  private readonly transport: MistralOcrTransport;
  private readonly now: () => number;

  constructor(
    private readonly config: MistralOcrConfig,
    dependencies: MistralOcrProviderDependencies = {}
  ) {
    this.model = config.model;
    this.transport = dependencies.transport ?? new MistralOcrHttpTransport(config);
    this.now = dependencies.now ?? Date.now;
  }

  async extract(source: DocumentExtractionSource): Promise<ExtractedDocument> {
    const startedAt = this.now();

    try {
      const rawResponse = await this.transport.process(source);
      const mapped = mapMistralOcrResponse(rawResponse, {
        fileName: source.fileName,
        mimeType: source.mimeType
      });
      const document = {
        ...mapped,
        metadata: {
          provider: this.name,
          model: this.model,
          durationMs: Math.max(0, this.now() - startedAt)
        }
      };
      const parsedDocument = extractedDocumentSchema.safeParse(document);
      if (!parsedDocument.success) {
        throw new DocumentExtractionError(
          "SCHEMA_VALIDATION",
          "Mistral OCR extracted document failed validation.",
          false
        );
      }

      return parsedDocument.data;
    } catch (error) {
      if (error instanceof DocumentExtractionError) throw error;
      throw new DocumentExtractionError("PROVIDER_UPSTREAM", "Mistral OCR request failed.", true);
    }
  }
}
