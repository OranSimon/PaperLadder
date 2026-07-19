import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PdfUploadField } from "./PdfUploadField";

describe("PdfUploadField", () => {
  it("offers one labeled PDF input with the supported language and limits", () => {
    render(<PdfUploadField file={null} pageCount={null} onFileSelect={vi.fn()} />);

    const input = screen.getByLabelText("PDF file");
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("accept", ".pdf,application/pdf");
    expect(input).toHaveAttribute("tabindex", "-1");
    expect(screen.getByText(/English-language research papers only/i)).toBeVisible();
    expect(screen.getByText(/50 MB maximum/i)).toBeVisible();
    expect(screen.getByText(/100 pages maximum/i)).toBeVisible();
    const chooser = screen.getByRole("button", { name: "Choose PDF" });
    expect(chooser).toBeEnabled();
    chooser.focus();
    expect(chooser).toHaveFocus();
  });

  it("sends files selected by the input or dropped on the target through one callback", () => {
    const onFileSelect = vi.fn();
    render(<PdfUploadField file={null} pageCount={null} onFileSelect={onFileSelect} />);
    const inputFile = new File(["input"], "input.pdf", { type: "application/pdf" });
    const droppedFile = new File(["drop"], "dropped.pdf", { type: "application/pdf" });

    fireEvent.change(screen.getByLabelText("PDF file"), { target: { files: [inputFile] } });
    const dropTarget = screen.getByRole("group", { name: "PDF upload" });
    fireEvent.dragEnter(dropTarget);
    expect(dropTarget).toHaveAttribute("data-dragging", "true");
    fireEvent.drop(dropTarget, { dataTransfer: { files: [droppedFile] } });

    expect(onFileSelect).toHaveBeenNthCalledWith(1, inputFile);
    expect(onFileSelect).toHaveBeenNthCalledWith(2, droppedFile);
    expect(dropTarget).toHaveAttribute("data-dragging", "false");
  });

  it("opens the native picker from the full drop surface or its keyboard-accessible button", () => {
    render(<PdfUploadField file={null} pageCount={null} onFileSelect={vi.fn()} />);
    const input = screen.getByLabelText("PDF file") as HTMLInputElement;
    const openPicker = vi.spyOn(input, "click");

    fireEvent.click(screen.getByRole("group", { name: "PDF upload" }));
    expect(openPicker).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Choose PDF" }));
    expect(openPicker).toHaveBeenCalledTimes(2);
  });

  it("retains the selected filename and size and adds page count after extraction", () => {
    render(
      <PdfUploadField
        file={{ name: "methods.pdf", size: 2048 }}
        pageCount={12}
        onFileSelect={vi.fn()}
      />
    );

    expect(screen.getByText("methods.pdf")).toBeVisible();
    expect(screen.getByText("2 KB")).toBeVisible();
    expect(screen.getByText("12 pages")).toBeVisible();
  });
});
