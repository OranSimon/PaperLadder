import { describe, expect, it } from "vitest";
import {
  PHASE_1_MAX_ESTIMATED_INPUT_TOKENS,
  assertWithinInputBudget,
  estimateInputTokens
} from "../inputBudget";

describe("structured-generation input budget", () => {
  it("estimates one token for every four input characters", () => {
    expect(estimateInputTokens("")).toBe(0);
    expect(estimateInputTokens("abcd".repeat(10))).toBe(10);
    expect(estimateInputTokens("abcde")).toBe(2);
  });

  it("accepts input at the Phase 1 budget", () => {
    expect(assertWithinInputBudget("x".repeat(800_000))).toBe(PHASE_1_MAX_ESTIMATED_INPUT_TOKENS);
  });

  it("rejects input above the budget with a typed safe error", () => {
    expect(() => assertWithinInputBudget("x".repeat(800_001), 200_000)).toThrowError(
      expect.objectContaining({
        name: "LLMInputBudgetError",
        code: "INPUT_TOO_LARGE",
        estimatedTokens: 200_001,
        maximumTokens: 200_000
      })
    );
  });
});
