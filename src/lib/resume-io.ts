import { pagesToPdf, type PdfLink, type PdfPage } from "./pdf";

/**
 * Download a resume.io share-link resume as a PDF.
 *
 * resume.io renders resumes server-side via `ssr.resume.tools`. Given a
 * public share URL of the form `https://resume.io/r/<SecureID>`, we:
 *   1. fetch page metadata (viewport size + link rectangles) from the
 *      meta endpoint,
 *   2. download each page as a PNG rendering at high resolution,
 *   3. embed each page into a PDF sized to the resume's viewport, with
 *      clickable link annotations preserved.
 *
 * This mirrors the approach of the (now-unmaintained) `resumeio2pdf` tool,
 * using resume.io's own rendering service so no headless browser is needed.
 */

const SHARE_URL_RE = /^https?:\/\/(?:www\.)?resume\.io\/r\/([A-Za-z0-9]+)\/?$/i;

const META_URL = "https://ssr.resume.tools/meta/ssid-%s?cache=%s";
const PAGE_IMG_URL =
  "https://ssr.resume.tools/to-image/ssid-%s-%d.png?cache=%s&size=%d";

/** Render width in pixels. 1800 matches resume.io's high-res rendering. */
const RENDER_SIZE = 1800;

const FETCH_TIMEOUT_MS = 30_000;

export type ResumeIoResult = {
  pdf: Buffer;
  /** Suggested filename (without extension). */
  name: string;
  /** Number of pages rendered. */
  pages: number;
};

/** Extract the SecureID from a resume.io share URL. Returns null if invalid. */
export function parseResumeIoUrl(input: string): string | null {
  const m = input.trim().match(SHARE_URL_RE);
  return m ? m[1] : null;
}

/** True if the string looks like a resume.io share URL. */
export function isResumeIoUrl(input: string): boolean {
  return parseResumeIoUrl(input) !== null;
}

type MetaLink = {
  url?: string;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
};

type MetaViewport = { width: number; height: number };

type MetaPage = {
  links?: MetaLink[];
  viewport: MetaViewport;
};

type MetaInfo = {
  pages?: MetaPage[];
};

/**
 * Download a resume.io resume and return it as a PDF buffer.
 * Throws a descriptive Error on any failure (bad URL, fetch error, etc.).
 */
export async function downloadResumeIoPdf(
  url: string,
): Promise<ResumeIoResult> {
  const sid = parseResumeIoUrl(url);
  if (!sid) {
    throw new Error(
      "Invalid resume.io URL. Expected a share link like https://resume.io/r/<SecureID>.",
    );
  }

  const cache = new Date().toISOString();
  const meta = await fetchMeta(sid, cache);
  if (!meta.pages || meta.pages.length === 0) {
    throw new Error("Resume has no pages, or the share link is not public.");
  }

  const pages: PdfPage[] = [];
  for (let i = 0; i < meta.pages.length; i++) {
    const p = meta.pages[i];
    if (!p.viewport || !p.viewport.width || !p.viewport.height) {
      throw new Error(`Page ${i + 1} is missing viewport dimensions.`);
    }
    const data = await fetchPageImage(sid, i + 1, cache);
    pages.push({
      data,
      mime: "image/png",
      width: p.viewport.width,
      height: p.viewport.height,
      links: normalizeLinks(p.links),
    });
  }

  const pdf = await pagesToPdf(pages);
  return { pdf, name: `resume_${sid}`, pages: pages.length };
}

function normalizeLinks(links?: MetaLink[]): PdfLink[] | undefined {
  if (!links || links.length === 0) return undefined;
  const out: PdfLink[] = [];
  for (const l of links) {
    if (!l.url) continue;
    if (
      typeof l.left !== "number" ||
      typeof l.top !== "number" ||
      typeof l.width !== "number" ||
      typeof l.height !== "number"
    ) {
      continue;
    }
    out.push({
      url: l.url,
      x: l.left,
      y: l.top,
      width: l.width,
      height: l.height,
    });
  }
  return out.length > 0 ? out : undefined;
}

async function fetchMeta(sid: string, cache: string): Promise<MetaInfo> {
  const url = META_URL.replace("%s", sid).replace("%s", cache);
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(
      `Could not fetch resume metadata (HTTP ${res.status}). Check that the share link is public.`,
    );
  }
  return (await res.json()) as MetaInfo;
}

async function fetchPageImage(
  sid: string,
  pageNum: number,
  cache: string,
): Promise<Buffer> {
  const url = PAGE_IMG_URL.replace("%s", sid)
    .replace("%d", String(pageNum))
    .replace("%s", cache)
    .replace("%d", String(RENDER_SIZE));
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(`Could not download page ${pageNum} (HTTP ${res.status}).`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0) {
    throw new Error(`Page ${pageNum} returned an empty image.`);
  }
  return buf;
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "images-2-losslesspdf/1.0 (+resume.io)" },
    });
  } finally {
    clearTimeout(timer);
  }
}
