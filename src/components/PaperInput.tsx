"use client";

export function PaperInput({
  value,
  isBusy,
  onChange,
  onSubmit
}: {
  value: string;
  isBusy: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  return (
    <section className="panel input-panel">
      <div className="panel-heading">
        <p className="eyebrow">Input</p>
        <h2>Paper text</h2>
      </div>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Paper text"
      />
      <button className="primary-button" type="button" disabled={isBusy} onClick={onSubmit}>
        {isBusy ? "Processing" : "Build ladder"}
      </button>
    </section>
  );
}
