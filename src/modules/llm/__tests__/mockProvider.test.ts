import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MockLLMProvider } from "../mockProvider";

describe("mock llm provider", () => {
  it("rejects malformed structured inputs", async () => {
    const provider = new MockLLMProvider();

    await expect(
      provider.generateStructured({
        prompt: "",
        schemaName: "",
        value: { conceptId: "concept_attention" },
        schema: z.object({
          conceptId: z.string(),
          explanation: z.string()
        })
      })
    ).rejects.toThrow("Invalid structured data");
  });

  it("returns validated structured values", async () => {
    const provider = new MockLLMProvider();

    const value = await provider.generateStructured({
      prompt: "Generate an explanation",
      schemaName: "explanation",
      value: { conceptId: "concept_attention", explanation: "Token weighting." },
      schema: z.object({
        conceptId: z.string(),
        explanation: z.string()
      })
    });

    expect(value).toEqual({
      conceptId: "concept_attention",
      explanation: "Token weighting."
    });
  });
});
