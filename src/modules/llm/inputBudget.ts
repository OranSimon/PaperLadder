export const PHASE_1_MAX_ESTIMATED_INPUT_TOKENS = 200_000;

export class LLMInputBudgetError extends Error {
  readonly code: "INPUT_TOO_LARGE";

  constructor(
    code: "INPUT_TOO_LARGE",
    readonly estimatedTokens: number,
    readonly maximumTokens: number
  ) {
    super(`Estimated input size exceeds the ${maximumTokens}-token limit.`);
    this.name = "LLMInputBudgetError";
    this.code = code;
  }
}

export function estimateInputTokens(value: string): number {
  return Math.ceil(value.length / 4);
}

export function assertWithinInputBudget(
  value: string,
  maximum = PHASE_1_MAX_ESTIMATED_INPUT_TOKENS
): number {
  const estimated = estimateInputTokens(value);
  if (estimated > maximum) {
    throw new LLMInputBudgetError("INPUT_TOO_LARGE", estimated, maximum);
  }
  return estimated;
}
