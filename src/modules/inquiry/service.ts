import type { InquiryAnswer, InquiryAnswerInput } from "./types";

export interface InquiryAnswerProvider {
  answer(input: InquiryAnswerInput): Promise<InquiryAnswer>;
}
