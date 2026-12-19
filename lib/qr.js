import QRCode from "qrcode";

/** A QR code as an SVG string, made here on our own server (no outside QR service sees the link). */
export const qrSvg = (text, { dark = "#0C1D32", light = "#FFFFFF" } = {}) =>
  QRCode.toString(String(text), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark, light } });
