// The words of a PDF and where they stand, read in the browser: the file itself never leaves the device.
// The reader is large, so it is only fetched when someone picks a PDF.
let worker = null;

/** Pages of [x, y, width, text]. Throws { name: "PasswordException", code: 1 (needed) | 2 (wrong) } for a locked file. */
export async function pdfText(data, password) {
  // The check leaves the reader out of the server's own files, which have a size limit.
  const pdfjs = typeof window === "undefined" ? null : await import("pdfjs-dist/legacy/build/pdf.mjs");
  worker ||= new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  pdfjs.GlobalWorkerOptions.workerPort = worker;
  // pdf.js takes the bytes over, so it gets its own copy and the caller can try again with a password.
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), password });
  try {
    const doc = await task.promise,
      pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n),
        view = page.getViewport({ scale: 1 }),
        { items } = await page.getTextContent();
      pages.push(
        items
          .filter((i) => i.str?.trim())
          .map((i) => {
            const [x, y] = view.convertToViewportPoint(i.transform[4], i.transform[5]);
            return [x, y, i.width, i.str];
          })
      );
      page.cleanup();
    }
    return pages;
  } finally {
    task.destroy();
  }
}
