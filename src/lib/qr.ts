import qrcode from "qrcode-generator";

/** QR code as an inline SVG (one path, no external request). Used for the UPI payment QR on the order page. */
export function qrSvg(text: string, opts: { size?: number; label?: string } = {}): string {
  const qr = qrcode(0, "M");
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  const m = 2; // quiet zone in modules
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  const full = n + m * 2;
  const size = opts.size ?? 220;
  const label = (opts.label ?? "QR code").replace(/[<>&"]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}" width="${size}" height="${size}" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
}

/** Standard UPI deep link (NPCI format). Amount in whole rupees. */
export function upiUri(upiId: string, payee: string, amount: number, note: string): string {
  return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payee)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note)}`;
}
