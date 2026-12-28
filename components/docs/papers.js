/** Getting a paper (a PDF from /api/papers) and saving, printing or sharing it. */
async function get(href) {
  const res = await fetch(href, { credentials: "same-origin" });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "The paper did not open. Try again.");
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") || "")?.[1] || "Zulhaco.pdf";
  return new File([await res.blob()], name, { type: "application/pdf" });
}
const phone = () => matchMedia("(pointer: coarse)").matches;
const later = (url) => setTimeout(() => URL.revokeObjectURL(url), 60000);

export async function savePaper(href) {
  const file = await get(href),
    a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  later(a.href);
}
/** On a computer the print screen opens straight away; a phone opens the paper, and prints it from its own menu. */
export async function printPaper(href) {
  if (phone()) {
    if (!window.open(href, "_blank")) location.href = href;
    return;
  }
  const url = URL.createObjectURL(await get(href)),
    frame = document.createElement("iframe");
  frame.title = "Paper to print";
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
  await new Promise((done) => {
    frame.onload = done;
    frame.src = url;
    document.body.appendChild(frame);
  });
  try {
    frame.contentWindow.focus();
    frame.contentWindow.print();
  } catch {
    window.open(url, "_blank");
  }
  later(url);
  setTimeout(() => frame.remove(), 60000);
}
/** The phone's own share sheet, with the PDF attached. False when the person closed it. */
export async function sharePaper(href) {
  const file = await get(href);
  if (!navigator.canShare?.({ files: [file] })) return savePaper(href);
  await navigator.share({ files: [file], title: file.name.replace(/\.pdf$/, "").replace(/[_-]+/g, " ") }).catch((e) => {
    if (e.name !== "AbortError") throw e;
  });
}
export const canSharePapers = () => {
  try {
    return navigator.canShare({ files: [new File([""], "a.pdf", { type: "application/pdf" })] });
  } catch {
    return false;
  }
};
