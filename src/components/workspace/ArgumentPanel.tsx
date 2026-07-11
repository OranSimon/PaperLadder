"use client";

import { useState } from "react";
import type { StartInquiryInput } from "@/features/paper-workspace/usePaperWorkspace";
import type { ArgumentNode, SourceAnchor } from "@/modules/paper-analysis/types";

interface ArgumentPanelProps {
  arguments: ArgumentNode[];
  selectedItemId: string | null;
  selectAnalysisItem: (itemId: string, tab: "arguments", source: SourceAnchor) => void;
  startInquiry: (input: StartInquiryInput) => Promise<boolean>;
}

const nodeTypeLabels: Record<ArgumentNode["type"], string> = {
  research_problem: "Research problem",
  premise: "Premise",
  claim: "Claim",
  evidence: "Evidence",
  inference: "Inference",
  conclusion: "Conclusion",
  limitation: "Limitation"
};

interface ArgumentNodeItemProps extends Omit<ArgumentPanelProps, "arguments"> {
  node: ArgumentNode;
  expandedNodeIds: Set<string>;
  toggleNode: (nodeId: string) => void;
}

function ArgumentNodeItem({
  node,
  selectedItemId,
  selectAnalysisItem,
  startInquiry,
  expandedNodeIds,
  toggleNode
}: ArgumentNodeItemProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedNodeIds.has(node.id);

  return (
    <li className="argument-node">
      <article
        className="analysis-card argument-node-card"
        data-selected={selectedItemId === node.id}
      >
        <div className="argument-node-heading">
          <span className="analysis-badge">{nodeTypeLabels[node.type]}</span>
          {hasChildren ? (
            <button
              type="button"
              className="outline-toggle"
              aria-expanded={isExpanded}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${node.title}`}
              onClick={() => toggleNode(node.id)}
            >
              {isExpanded ? "−" : "+"}
            </button>
          ) : null}
        </div>
        <h3>{node.title}</h3>
        <p>{node.summary}</p>
        {node.relation ? <p className="argument-relation">Relation: {node.relation}</p> : null}
        <div className="analysis-actions">
          <button
            type="button"
            onClick={() => selectAnalysisItem(node.id, "arguments", node.source)}
          >
            View in paper
          </button>
          <button
            type="button"
            onClick={() =>
              void startInquiry({
                question: `Can you explain ${node.title} in this paper?`,
                type: "freeform",
                source: node.source
              })
            }
          >
            Ask about this
          </button>
          {node.relation ? (
            <button
              type="button"
              onClick={() =>
                void startInquiry({
                  question: `How does ${node.title} ${node.relation} the paper's argument?`,
                  type: "logic",
                  source: node.source
                })
              }
            >
              Explain relation
            </button>
          ) : null}
        </div>
      </article>
      {hasChildren && isExpanded ? (
        <ul className="argument-outline">
          {node.children.map((child) => (
            <ArgumentNodeItem
              key={child.id}
              node={child}
              selectedItemId={selectedItemId}
              selectAnalysisItem={selectAnalysisItem}
              startInquiry={startInquiry}
              expandedNodeIds={expandedNodeIds}
              toggleNode={toggleNode}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function ArgumentPanel(props: ArgumentPanelProps) {
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(() => new Set());

  function toggleNode(nodeId: string) {
    setExpandedNodeIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }

  return (
    <ul className="argument-outline argument-outline-root">
      {props.arguments.map((node) => (
        <ArgumentNodeItem
          key={node.id}
          {...props}
          node={node}
          expandedNodeIds={expandedNodeIds}
          toggleNode={toggleNode}
        />
      ))}
    </ul>
  );
}
