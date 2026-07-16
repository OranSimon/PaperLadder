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
        sourceAnchors: []
      },
      {
        id: makeId("concept"),
        name: "Vector Representation",
        description: "A numeric encoding that lets models compare objects mathematically.",
        sourceAnchors: []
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
