export interface ExtractedPdfPage {
  page_number: number;
  text: string;
  method: string;
}

export async function extractPdfPagesClient(file: File): Promise<ExtractedPdfPage[]> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/legacy/build/pdf.worker.mjs",
      import.meta.url
    ).toString();
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data: bytes,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const doc = await loadingTask.promise;
  const pages: ExtractedPdfPage[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = "";
      let lastY: number | null = null;
      for (const item of tc.items as any[]) {
        const str = String(item?.str ?? "");
        const y = Array.isArray(item?.transform) ? Number(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3.5 && currentLine.trim()) {
          lines.push(currentLine.trim());
          currentLine = str;
        } else {
          currentLine +=
            (currentLine && str && !currentLine.endsWith(" ") && !str.startsWith(" ") ? " " : "") +
            str;
        }
        if (y !== null) lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pages.push({ page_number: p, text: lines.join("\n").trim(), method: "client_text" });
    }
  } finally {
    await doc.destroy();
  }
  return pages;
}
