/** Save the documents on the page as an A4 PDF file, straight to the device (no print screen).
 *  Each document is copied into a hidden A4-wide box (the same layout as the print), turned into a sharp image,
 *  and cut into A4 pages at the edge of a row or a section, never through the middle of a line. */
const MM = { page: [210, 297], margin: 10 };

function breaks(el) {
  const top = el.getBoundingClientRect().top;
  // Cut after a row or a section, or just above a heading (so a heading never ends a page).
  const sel = "tr, h3, .doc-top, .doc-stamp, .doc-after, .doc-foot, .doc-card, .doc-body > *, .doc-totals > div, p";
  return [...el.querySelectorAll(sel)]
    .map((e) => {
      const r = e.getBoundingClientRect();
      return Math.round((e.tagName === "H3" ? r.top - 4 : r.bottom) - top);
    })
    .filter((y) => y > 0)
    .sort((a, b) => a - b);
}
const loadImage = (src) =>
  new Promise((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = fail;
    i.src = src;
  });

export async function downloadPdf(fileName) {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const docs = [...document.querySelectorAll(".doc:not(.job-label)")];
  if (!docs.length) throw new Error("Nothing to download on this page.");
  const name = fileName || docs[0].dataset.file || "Zulhaco-document.pdf";
  const host = document.createElement("div");
  host.className = "doc-export";
  host.setAttribute("aria-hidden", "true");
  document.body.appendChild(host);
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = MM.page[0] - 2 * MM.margin,
    H = MM.page[1] - 2 * MM.margin,
    ratio = 3;
  let first = true;
  try {
    await document.fonts?.ready;
    for (const d of docs) {
      host.innerHTML = "";
      const wrap = document.createElement("div");
      wrap.className = "doc-wrap";
      wrap.appendChild(d.cloneNode(true));
      host.appendChild(wrap);
      const el = wrap.firstChild;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const pxW = el.offsetWidth,
        pxH = el.offsetHeight,
        perPage = Math.floor((H / W) * pxW),
        cuts = breaks(el);
      const canvas = await toCanvas(el, { pixelRatio: ratio, cacheBust: true, width: pxW, height: pxH });
      const img = await loadImage(canvas.toDataURL("image/png"));
      for (let start = 0; start < pxH - 2;) {
        let end = Math.min(pxH, start + perPage);
        if (end < pxH) {
          const fit = cuts.filter((y) => y > start + perPage * 0.4 && y <= start + perPage).pop();
          if (fit) end = fit;
        }
        const slice = document.createElement("canvas");
        slice.width = pxW * ratio;
        slice.height = (end - start) * ratio;
        slice
          .getContext("2d")
          .drawImage(img, 0, start * ratio, slice.width, slice.height, 0, 0, slice.width, slice.height);
        if (!first) pdf.addPage();
        first = false;
        pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", MM.margin, MM.margin, W, ((end - start) * W) / pxW);
        start = end;
      }
    }
    pdf.setProperties({ title: name.replace(/\.pdf$/, "").replace(/[_-]+/g, " "), creator: "Zulhaco Horizon Ltd" });
    pdf.save(name);
  } finally {
    host.remove();
  }
}
