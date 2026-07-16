export const syntheticPaperText = `Traceable Grounded Retrieval

Abstract
We study Grounded retrieval, a method that connects each analysis item to exact source anchors. The approach uses Anchor coverage and Citation precision to measure traceability.

Introduction
Source anchors improve traceability by showing readers where every accepted statement originated. We ask whether explicit grounding can make automated paper analysis easier to verify.

Method
Grounded retrieval generates candidate statements and validates every supplied section and block reference. The validation step catches unsupported references before they enter the accepted analysis.

Experiments
On a synthetic evaluation set, anchor validation increased Citation precision from 0.61 to 0.89 while Anchor coverage reached 92 percent.

Limitations
The evaluation uses synthetic papers only, so the results may not transfer to noisy scanned documents.

Conclusion
Exact anchors improve analysis traceability, and validation catches unsupported references before results reach readers.`;
