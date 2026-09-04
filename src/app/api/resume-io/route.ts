import { downloadResumeIoPdf, parseResumeIoUrl } from "@/lib/resume-io";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST JSON `{ "url": "https://resume.io/r/<SecureID>" }`.
 * Returns the rendered resume as a PDF file.
 */
export async function POST(req: Request) {
  let body: { url?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json(
      { ok: false, error: "Expected JSON body with a `url` field." },
      { status: 400 },
    );
  }

  const url = typeof body.url === "string" ? body.url.trim() : "";
  if (!url) {
    return Response.json(
      { ok: false, error: "Missing `url` field." },
      { status: 400 },
    );
  }
  if (!parseResumeIoUrl(url)) {
    return Response.json(
      {
        ok: false,
        error:
          "Invalid resume.io URL. Expected a share link like https://resume.io/r/<SecureID>.",
      },
      { status: 400 },
    );
  }

  try {
    const { pdf, name, pages } = await downloadResumeIoPdf(url);
    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${name}.pdf"`,
        "Content-Length": String(pdf.length),
        "X-Resume-Pages": String(pages),
      },
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: `Resume download failed: ${String(err)}` },
      { status: 502 },
    );
  }
}
