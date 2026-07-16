import type { FormEvent } from "react";
import type { WorkspaceState } from "@/features/paper-workspace/workspaceTypes";

export interface ImportWorkspaceProps {
  value: string;
  status: WorkspaceState["status"];
  error: string | null;
  onChange(value: string): void;
  onLoadSample(): void;
  onAnalyze(): void;
}

export function ImportWorkspace({
  value,
  status,
  error,
  onChange,
  onLoadSample,
  onAnalyze
}: ImportWorkspaceProps) {
  const isAnalyzing = status === "analyzing";

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onAnalyze();
  }

  return (
    <main className="import-workspace">
      <section className="import-card" aria-labelledby="import-heading">
        <p className="brand-mark">PaperLadder</p>
        <h1 id="import-heading">Read research without losing the thread.</h1>
        <p className="product-copy">Understand the paper. Capture how you learned it.</p>

        <form className="import-form" onSubmit={handleSubmit}>
          <label htmlFor="paper-text">Paste paper text</label>
          <textarea
            id="paper-text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Paste an abstract, section, or full paper here…"
          />

          <p className="provider-privacy-notice">
            If this PaperLadder instance uses DeepSeek, submitting sends the pasted paper text to
            DeepSeek for analysis. API credentials remain on the server.
          </p>

          <div className="import-actions">
            <button className="primary-button" type="submit" disabled={isAnalyzing}>
              {isAnalyzing ? "Structuring and analyzing paper…" : "Analyze paper"}
            </button>
            <button type="button" onClick={onLoadSample} disabled={isAnalyzing}>
              Load sample paper
            </button>
          </div>
        </form>

        {error ? (
          <p role="alert" className="error-message">
            {error}
          </p>
        ) : null}

        <div className="future-imports" aria-label="Future paper import options">
          <button type="button" disabled aria-label="PDF support coming soon">
            PDF
          </button>
          <button type="button" disabled aria-label="arXiv support coming soon">
            arXiv
          </button>
          <button type="button" disabled aria-label="DOI support coming soon">
            DOI
          </button>
        </div>
      </section>
    </main>
  );
}
