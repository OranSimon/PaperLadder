export const bundledSamplePaperText = `Attention Is All You Need

Abstract
We introduce an attention-based architecture that removes recurrence and enables parallelization.

Introduction
Sequence models commonly depend on recurrence, which creates a computational bottleneck during training. We instead rely on attention to connect positions directly.

Method
The model uses self-attention to compute contextual representations for every token without recurrent state updates.

Experiments
Parallelization shortens training time while self-attention preserves strong sequence modeling results.

Limitations
Self-attention has a computational bottleneck for very long sequences because pairwise interactions grow with sequence length.`;
