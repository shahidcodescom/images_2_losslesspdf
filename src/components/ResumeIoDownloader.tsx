"use client";

import { useState } from "react";

const URL_RE = /^https?:\/\/(?:www\.)?resume\.io\/r\/[A-Za-z0-9]+\/?$/i;

export default function ResumeIoDownloader() {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState<string>("resume.pdf");
  const [pdfSize, setPdfSize] = useState<number | null>(null);

  const trimmed = url.trim();
  const valid = URL_RE.test(trimmed);

  const resetDownload = () => {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setDownloadUrl(null);
    setPdfSize(null);
  };

  const download = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    resetDownload();
    try {
      const res = await fetch("/api/resume-io", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Request failed (${res.status})`);
      }
      const blob = await res.blob();
      setPdfSize(blob.size);
      const sid = trimmed.match(/\/r\/([A-Za-z0-9]+)/)?.[1] ?? "resume";
      setDownloadName(`resume_${sid}.pdf`);
      setDownloadUrl(URL.createObjectURL(blob));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 sm:p-8">
      <header className="mb-4">
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          resume.io → PDF
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Paste a public resume.io share link to download it as a PDF.
        </p>
      </header>

      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="url"
          inputMode="url"
          placeholder="https://resume.io/r/yourSecureID"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && valid) download();
          }}
          className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-4 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={download}
          disabled={busy || !valid}
          className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-6 py-2.5 text-white dark:text-zinc-900 font-medium disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition whitespace-nowrap"
        >
          {busy ? "Fetching…" : "Download PDF"}
        </button>
      </div>

      {url && !valid && (
        <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
          Enter a resume.io share URL like https://resume.io/r/abc123XYZ
        </p>
      )}

      {error && (
        <div className="mt-4 rounded-lg bg-red-50 dark:bg-red-950/30 p-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {downloadUrl && (
        <div className="mt-4">
          <a
            href={downloadUrl}
            download={downloadName}
            className="inline-flex items-center rounded-lg border border-zinc-300 dark:border-zinc-700 px-6 py-3 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            ⬇ Download PDF
            {pdfSize !== null && (
              <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">
                ({(pdfSize / 1024).toFixed(0)} KB)
              </span>
            )}
          </a>
        </div>
      )}
    </section>
  );
}
