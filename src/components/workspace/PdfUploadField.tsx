"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type MouseEvent } from "react";
import type { SelectedFileMetadata } from "@/features/paper-import/importTypes";

export interface PdfUploadFieldProps {
  file: SelectedFileMetadata | null;
  pageCount: number | null;
  disabled?: boolean;
  onFileSelect(file: File | null): void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  const megabytes = bytes / (1024 * 1024);
  return `${megabytes >= 10 ? Math.round(megabytes) : megabytes.toFixed(1)} MB`;
}

export function PdfUploadField({
  file,
  pageCount,
  disabled = false,
  onFileSelect
}: PdfUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    onFileSelect(event.currentTarget.files?.[0] ?? null);
    event.currentTarget.value = "";
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!disabled) setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    onFileSelect(event.dataTransfer.files[0] ?? null);
  }

  function openPicker() {
    if (!disabled) inputRef.current?.click();
  }

  function handleTargetClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target !== inputRef.current) openPicker();
  }

  return (
    <div className="pdf-upload-field">
      <div
        className="pdf-drop-target"
        role="group"
        aria-label="PDF upload"
        data-dragging={isDragging ? "true" : "false"}
        data-disabled={disabled ? "true" : "false"}
        onClick={handleTargetClick}
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <label className="visually-hidden" htmlFor="paper-pdf">
          PDF file
        </label>
        <input
          ref={inputRef}
          className="visually-hidden"
          id="paper-pdf"
          type="file"
          accept=".pdf,application/pdf"
          tabIndex={-1}
          aria-describedby="pdf-upload-constraints"
          disabled={disabled}
          onChange={handleInputChange}
        />
        <p className="pdf-drop-title">Drop a PDF here</p>
        <p className="pdf-drop-alternative">or</p>
        <button
          type="button"
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            openPicker();
          }}
        >
          Choose PDF
        </button>
        <p id="pdf-upload-constraints" className="pdf-upload-constraints">
          English-language research papers only · 50 MB maximum · 100 pages maximum
        </p>
      </div>

      {file ? (
        <dl className="pdf-file-metadata" aria-label="Selected PDF">
          <div>
            <dt>File</dt>
            <dd>{file.name}</dd>
          </div>
          <div>
            <dt>Size</dt>
            <dd>{formatFileSize(file.size)}</dd>
          </div>
          {pageCount !== null ? (
            <div>
              <dt>Length</dt>
              <dd>
                {pageCount} {pageCount === 1 ? "page" : "pages"}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </div>
  );
}
