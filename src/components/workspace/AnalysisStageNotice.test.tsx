import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AnalysisStageNotice } from "./AnalysisStageNotice";

describe("AnalysisStageNotice", () => {
  it("shows a retry control for a failed retryable stage", () => {
    const onRetry = vi.fn();
    render(
      <AnalysisStageNotice
        status={{
          stage: "arguments",
          status: "failed",
          message: "Argument output could not be grounded.",
          retryable: true
        }}
        retrying={false}
        onRetry={onRetry}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Argument output could not be grounded.");
    const retry = screen.getByRole("button", { name: "Retry Arguments" });
    expect(retry).toBeEnabled();
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders nothing for a completed stage", () => {
    const { container } = render(
      <AnalysisStageNotice
        status={{ stage: "overview", status: "completed", retryable: true }}
        retrying={false}
        onRetry={vi.fn()}
      />
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("disables retry while the same stage is retrying", () => {
    render(
      <AnalysisStageNotice
        status={{
          stage: "arguments",
          status: "failed",
          message: "Argument output could not be grounded.",
          retryable: true
        }}
        retrying
        onRetry={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Retrying Arguments…" })).toBeDisabled();
  });

  it("shows partial output messaging without offering retry", () => {
    render(
      <AnalysisStageNotice
        status={{
          stage: "concepts",
          status: "partial",
          message: "Some concept sources were omitted.",
          retryable: true
        }}
        retrying={false}
        onRetry={vi.fn()}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Some concept sources were omitted.");
    expect(screen.queryByRole("button", { name: /Retry Concepts/ })).toBeNull();
  });

  it("uses a safe fallback when a failed stage has no message", () => {
    render(
      <AnalysisStageNotice
        status={{ stage: "arguments", status: "failed", retryable: false }}
        retrying={false}
        onRetry={vi.fn()}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Arguments analysis could not be completed."
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});
