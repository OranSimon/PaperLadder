"use client";

import { useState } from "react";
import type { StartInquiryInput } from "@/features/paper-workspace/usePaperWorkspace";
import type { ArgumentNode, ArgumentRelation, SourceAnchor } from "@/modules/paper-analysis/types";
import { validateSourceAnchor } from "@/modules/paper-structure/anchors";
import type { PaperStructure } from "@/modules/paper-structure/types";

interface ArgumentPanelProps {
  document: PaperStructure;
  argumentNodes: ArgumentNode[];
  argumentRelations: ArgumentRelation[];
  selectedItemId: string | null;
  selectAnalysisItem: (itemId: string, tab: "arguments", source: SourceAnchor) => void;
  startInquiry: (input: StartInquiryInput) => Promise<boolean>;
}

const nodeKindLabels: Record<ArgumentNode["kind"], string> = {
  research_problem: "Research problem",
  premise: "Premise",
  claim: "Claim",
  evidence: "Evidence",
  inference: "Inference",
  conclusion: "Conclusion",
  limitation: "Limitation"
};

function relationLabel(relation: ArgumentRelation, nodesById: Map<string, ArgumentNode>): string {
  const source = nodesById.get(relation.sourceNodeId);
  const target = nodesById.get(relation.targetNodeId);
  return `${source ? nodeKindLabels[source.kind] : "Related node"} ${relation.type} ${target ? nodeKindLabels[target.kind] : "Related node"}`;
}

interface DocumentPosition {
  sectionOrder: number;
  blockOrder: number;
  startOffset: number;
}

function firstAnchorPosition(
  node: ArgumentNode,
  document: PaperStructure
): DocumentPosition | null {
  const anchor = node.provenance.sourceAnchors[0];
  if (anchor === undefined || validateSourceAnchor(document, anchor).length > 0) return null;

  const section = document.sections.find((candidate) => candidate.id === anchor.sectionId);
  const block = document.blocks.find((candidate) => candidate.id === anchor.blockId);
  if (section === undefined || block === undefined) return null;

  return {
    sectionOrder: section.order,
    blockOrder: block.order,
    startOffset: anchor.startOffset ?? 0
  };
}

function sortArgumentNodes(
  argumentNodes: ArgumentNode[],
  document: PaperStructure
): ArgumentNode[] {
  const positions = new Map(
    argumentNodes.map((node) => [node.id, firstAnchorPosition(node, document)])
  );

  return [...argumentNodes].sort((left, right) => {
    const leftPosition = positions.get(left.id) ?? null;
    const rightPosition = positions.get(right.id) ?? null;
    if (leftPosition === null || rightPosition === null) {
      if (leftPosition !== rightPosition) return leftPosition === null ? 1 : -1;
      return left.id.localeCompare(right.id);
    }

    return (
      leftPosition.sectionOrder - rightPosition.sectionOrder ||
      leftPosition.blockOrder - rightPosition.blockOrder ||
      leftPosition.startOffset - rightPosition.startOffset ||
      left.id.localeCompare(right.id)
    );
  });
}

export function ArgumentPanel({
  document,
  argumentNodes,
  argumentRelations,
  selectedItemId,
  selectAnalysisItem,
  startInquiry
}: ArgumentPanelProps) {
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(() => new Set());
  const nodesById = new Map(argumentNodes.map((node) => [node.id, node]));
  const orderedNodes = sortArgumentNodes(argumentNodes, document);
  const relationsByNodeId = new Map<string, ArgumentRelation[]>();
  for (const relation of argumentRelations) {
    for (const nodeId of new Set([relation.sourceNodeId, relation.targetNodeId])) {
      relationsByNodeId.set(nodeId, [...(relationsByNodeId.get(nodeId) ?? []), relation]);
    }
  }

  const toggleRelations = (nodeId: string) => {
    setExpandedNodeIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  return (
    <ul className="argument-outline argument-outline-root">
      {orderedNodes.map((node) => {
        const source = node.provenance.sourceAnchors[0];
        const relations = relationsByNodeId.get(node.id) ?? [];
        const expanded = expandedNodeIds.has(node.id);
        return (
          <li className="argument-node" key={node.id}>
            <article
              className="analysis-card argument-node-card"
              data-selected={selectedItemId === node.id}
            >
              <span className="analysis-badge">{nodeKindLabels[node.kind]}</span>
              <h3>{nodeKindLabels[node.kind]}</h3>
              <p>{node.statement}</p>
              <div className="analysis-actions">
                <button
                  type="button"
                  onClick={() => selectAnalysisItem(node.id, "arguments", source)}
                >
                  View in paper
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void startInquiry({
                      question: `Can you explain this ${nodeKindLabels[node.kind].toLowerCase()} in the paper?`,
                      type: "freeform",
                      source
                    })
                  }
                >
                  Ask about this
                </button>
                {relations.length > 0 ? (
                  <button
                    type="button"
                    className="outline-toggle"
                    aria-expanded={expanded}
                    aria-label={`${expanded ? "Hide" : "Show"} relations for ${nodeKindLabels[node.kind]} (${node.id})`}
                    onClick={() => toggleRelations(node.id)}
                  >
                    {expanded ? "Hide" : "Show"} relations for {nodeKindLabels[node.kind]}
                  </button>
                ) : null}
              </div>
              {expanded ? (
                <ul
                  className="argument-relations"
                  aria-label={`${nodeKindLabels[node.kind]} relations`}
                >
                  {relations.map((relation) => {
                    const relatedNode = nodesById.get(
                      relation.sourceNodeId === node.id
                        ? relation.targetNodeId
                        : relation.sourceNodeId
                    );
                    const relationSource =
                      nodesById.get(relation.sourceNodeId)?.provenance.sourceAnchors[0] ?? source;
                    const label = relationLabel(relation, nodesById);
                    return (
                      <li key={relation.id} className="argument-relation">
                        <button
                          type="button"
                          onClick={() =>
                            void startInquiry({
                              question: `What role does this relation (${label}) play in the paper's argument?`,
                              type: "logic",
                              source: relationSource
                            })
                          }
                        >
                          {label}
                        </button>
                        {relatedNode === undefined ? null : <p>{relatedNode.statement}</p>}
                        {relation.explanation === undefined ? null : <p>{relation.explanation}</p>}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </article>
          </li>
        );
      })}
    </ul>
  );
}
