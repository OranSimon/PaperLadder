import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ImportProgress } from "./ImportProgress";

describe("ImportProgress", () => {
  it("shows honest PDF phases and exposes the active phase as polite status text", () => {
    const { container } = render(
      <ImportProgress sourceMode="pdf" phase="extracting" lastCompletedPhase="uploading" />
    );

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Extracting text with OCR");
    expect(status).not.toHaveTextContent(/%|\b\d+\b/);
    expect(within(status).queryByRole("list")).toBeNull();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Validating",
      "Uploading PDF",
      "Extracting text with OCR",
      "Analyzing paper",
      "Ready"
    ]);
    expect(container.querySelectorAll('[data-state="complete"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-state="active"]')).toHaveLength(1);
    expect(screen.getByText("Extracting text with OCR").closest("li")).toHaveAttribute(
      "data-state",
      "active"
    );
  });

  it("uses only analysis and ready phases for pasted text", () => {
    render(<ImportProgress sourceMode="text" phase="analyzing" lastCompletedPhase={null} />);

    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Analyzing paper",
      "Ready"
    ]);
    expect(screen.getByText("Analyzing paper").closest("li")).toHaveAttribute(
      "data-state",
      "active"
    );
  });

  it("keeps validation and upload complete after OCR fails", () => {
    const { container } = render(
      <ImportProgress sourceMode="pdf" phase="error" lastCompletedPhase="uploading" />
    );

    expect(container.querySelector('[data-state="active"]')).toBeNull();
    expect(container.querySelectorAll('[data-state="complete"]')).toHaveLength(2);
    expect(screen.getByText("Extracting text with OCR").closest("li")).toHaveAttribute(
      "data-state",
      "pending"
    );
    expect(screen.getByText("Analyzing paper").closest("li")).toHaveAttribute(
      "data-state",
      "pending"
    );
    expect(screen.getByRole("status")).toHaveTextContent("Import stopped");
  });

  it("keeps OCR phases complete when analysis fails after extraction", () => {
    const { container } = render(
      <ImportProgress sourceMode="pdf" phase="error" lastCompletedPhase="extracting" />
    );

    expect(container.querySelectorAll('[data-state="complete"]')).toHaveLength(3);
    expect(screen.getByText("Analyzing paper").closest("li")).toHaveAttribute(
      "data-state",
      "pending"
    );
  });
});
