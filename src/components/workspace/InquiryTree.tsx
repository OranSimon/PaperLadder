import type { InquiryNode, InquiryType } from "@/modules/inquiry/types";
import type { SourceAnchor } from "@/modules/paper-analysis/types";

interface InquiryTreeProps {
  inquiryId: string;
  root: InquiryNode;
  selectedParentId: string;
  selectParent: (nodeId: string) => void;
  focusSource: (source: SourceAnchor) => void;
  submitFollowUp: (
    inquiryId: string,
    parentNodeId: string,
    question: string,
    type: InquiryType,
    source: SourceAnchor
  ) => Promise<boolean>;
  disabled?: boolean;
}

function InquiryTreeNode({
  inquiryId,
  node,
  selectedParentId,
  selectParent,
  focusSource,
  submitFollowUp,
  disabled
}: InquiryTreeProps & { node: InquiryNode }) {
  return (
    <li className="inquiry-tree-node" data-selected={selectedParentId === node.id}>
      <article className="inquiry-node-card">
        <div className="inquiry-node-heading">
          <div>
            <span className="inquiry-type">{node.type}</span>
            <h3>{node.question}</h3>
          </div>
          <button type="button" disabled={disabled} onClick={() => selectParent(node.id)}>
            Follow up on this question
          </button>
        </div>

        <p className="inquiry-answer-summary">{node.answer.summary}</p>

        <h4>Reasoning</h4>
        <ol aria-label="Reasoning chain" className="reasoning-chain">
          {node.answer.reasoningChain.map((step, index) => (
            <li key={`${node.id}-reason-${index}`}>{step}</li>
          ))}
        </ol>

        <h4>Involved concepts</h4>
        <ul className="inquiry-concepts">
          {node.answer.involvedConcepts.map((concept) => (
            <li key={concept} className="inquiry-concept">
              {concept}
            </li>
          ))}
        </ul>

        <h4>Sources</h4>
        <div className="inquiry-source-actions">
          {node.answer.supportingSources.map((source, index) => (
            <button
              key={`${source.blockId}-${source.startOffset}-${index}`}
              type="button"
              onClick={() => focusSource(source)}
            >
              View source {index + 1}
            </button>
          ))}
        </div>

        {node.answer.suggestedFollowUps.length > 0 ? (
          <>
            <h4>Suggested follow-ups</h4>
            <div className="inquiry-suggestions">
              {node.answer.suggestedFollowUps.map((suggestion) => (
                <button
                  key={suggestion.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    void submitFollowUp(
                      inquiryId,
                      node.id,
                      suggestion.question,
                      suggestion.type,
                      node.source
                    )
                  }
                >
                  {suggestion.question}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </article>

      {node.children.length > 0 ? (
        <ul className="inquiry-tree-children">
          {node.children.map((child) => (
            <InquiryTreeNode
              key={child.id}
              inquiryId={inquiryId}
              root={child}
              node={child}
              selectedParentId={selectedParentId}
              selectParent={selectParent}
              focusSource={focusSource}
              submitFollowUp={submitFollowUp}
              disabled={disabled}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function InquiryTree(props: InquiryTreeProps) {
  return (
    <ul aria-label="Inquiry follow-up path" className="inquiry-tree">
      <InquiryTreeNode {...props} node={props.root} />
    </ul>
  );
}
