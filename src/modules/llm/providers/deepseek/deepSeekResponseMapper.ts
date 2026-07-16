import { z } from "zod";
import { LLMProviderError, type LLMProviderIssue } from "../../errors";

const deepSeekResponseSchema = z.object({
  model: z.string().min(1),
  choices: z.array(
    z.object({
      message: z
        .object({
          content: z.unknown().optional()
        })
        .optional()
    })
  ),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional()
    })
    .optional()
});

export interface DeepSeekMappedResponse<T> {
  output: T;
  model: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

export function toSafeDeepSeekIssues(issues: z.ZodIssue[]): LLMProviderIssue[] {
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

export function mapDeepSeekResponse<T>(
  responseBody: unknown,
  outputSchema: z.ZodType<T>
): DeepSeekMappedResponse<T> {
  const parsedResponse = deepSeekResponseSchema.safeParse(responseBody);
  if (!parsedResponse.success) {
    throw new LLMProviderError(
      "SCHEMA_VALIDATION",
      "DeepSeek returned an invalid response envelope.",
      false,
      toSafeDeepSeekIssues(parsedResponse.error.issues)
    );
  }

  const content = parsedResponse.data.choices[0]?.message?.content;
  if (typeof content !== "string" || content.trim().length === 0) {
    throw new LLMProviderError("EMPTY_CONTENT", "DeepSeek returned no final content.", true);
  }

  let decodedContent: unknown;
  try {
    decodedContent = JSON.parse(content);
  } catch {
    throw new LLMProviderError(
      "MALFORMED_JSON",
      "DeepSeek final content was not valid JSON.",
      false
    );
  }

  const parsedOutput = outputSchema.safeParse(decodedContent);
  if (!parsedOutput.success) {
    throw new LLMProviderError(
      "SCHEMA_VALIDATION",
      "DeepSeek final content failed schema validation.",
      false,
      toSafeDeepSeekIssues(parsedOutput.error.issues)
    );
  }

  const { prompt_tokens: inputTokens, completion_tokens: outputTokens } =
    parsedResponse.data.usage ?? {};
  const usage =
    inputTokens === undefined && outputTokens === undefined
      ? undefined
      : {
          ...(inputTokens === undefined ? {} : { inputTokens }),
          ...(outputTokens === undefined ? {} : { outputTokens })
        };

  return {
    output: parsedOutput.data,
    model: parsedResponse.data.model,
    ...(usage === undefined ? {} : { usage })
  };
}
