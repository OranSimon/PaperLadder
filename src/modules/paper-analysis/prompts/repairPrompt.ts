import type { LLMMessage } from "@/modules/llm/types";

export interface SanitizedRepairIssue {
  code: string;
  path: string;
  severity: "warning" | "error";
}

export function buildRepairPrompt(
  originalMessages: LLMMessage[],
  issues: SanitizedRepairIssue[]
): LLMMessage[] {
  return [
    ...originalMessages,
    {
      role: "user",
      content: [
        "The previous JSON response was rejected. Return one corrected JSON object that follows the original instructions.",
        "Correct only the validation problems listed below. Do not repeat invalid content, add commentary, or include reasoning fields.",
        JSON.stringify({ issues })
      ].join("\n")
    }
  ];
}
