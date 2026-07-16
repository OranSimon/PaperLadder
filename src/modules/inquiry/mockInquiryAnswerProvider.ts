import { inquiryAnswerSchema } from "./schemas";
import type { InquiryAnswerProvider } from "./service";
import type { InquiryAnswerInput, InquiryType } from "./types";

interface AnswerCopy {
  lens: string;
  followUp: string;
  followUpType: InquiryType;
}

const answerCopyByType: Record<InquiryType, AnswerCopy> = {
  term: {
    lens: "Define the key term in the source before connecting it to the question",
    followUp: "How is this term used elsewhere in the paper?",
    followUpType: "association"
  },
  mechanism: {
    lens: "Trace the process from the source statement to its resulting behavior",
    followUp: "Which step in this mechanism is most important?",
    followUpType: "logic"
  },
  logic: {
    lens: "Connect the source premise to the conclusion through its intermediate consequence",
    followUp: "What assumption does this reasoning depend on?",
    followUpType: "critique"
  },
  evidence: {
    lens: "Identify what the cited passage supports and the limit of that support",
    followUp: "What additional evidence would strengthen this claim?",
    followUpType: "critique"
  },
  formula: {
    lens: "Relate each part of the formula to the behavior described by the source",
    followUp: "How would changing one term affect the result?",
    followUpType: "application"
  },
  comparison: {
    lens: "Compare the source approach with its relevant alternative along one shared dimension",
    followUp: "Where does the alternative have an advantage?",
    followUpType: "critique"
  },
  application: {
    lens: "Translate the source claim into a concrete situation where it could be used",
    followUp: "What constraint would limit this application?",
    followUpType: "critique"
  },
  critique: {
    lens: "Test the source claim against its assumptions, scope, and possible counterexamples",
    followUp: "What evidence would resolve this limitation?",
    followUpType: "evidence"
  },
  association: {
    lens: "Connect the source idea to a related concept while preserving the cited context",
    followUp: "How does this relationship affect the paper's argument?",
    followUpType: "logic"
  },
  freeform: {
    lens: "Answer the question directly using the cited passage as the starting context",
    followUp: "Which part of this answer should be explored next?",
    followUpType: "freeform"
  }
};

function stablePart(value: string): string {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export class MockInquiryAnswerProvider implements InquiryAnswerProvider {
  async answer(input: InquiryAnswerInput) {
    const copy = answerCopyByType[input.type];
    const followUpQuestion = copy.followUp;

    return inquiryAnswerSchema.parse({
      summary: `${copy.lens}. The source states: ${input.source.selectedText ?? "the selected block"}`,
      reasoningChain: [
        `Start with the cited source: ${input.source.selectedText ?? "the selected block"}`,
        `${copy.lens}.`,
        `Apply that reasoning to the question: ${input.question}`
      ],
      involvedConcepts: [input.type],
      supportingSources: [input.source],
      suggestedFollowUps: [
        {
          id: `follow_up_${stablePart(followUpQuestion)}`,
          question: followUpQuestion,
          type: copy.followUpType
        }
      ],
      source: input.source
    });
  }
}
