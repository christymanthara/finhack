import QRCode from "qrcode"

/** A QR code for a URL, drawn dark on white so a phone can read it on any theme. */
export async function QrCode({ url, label }: { url: string; label: string }) {
  const src = await QRCode.toDataURL(url, { margin: 2, width: 320, errorCorrectionLevel: "M" })
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={label} width={192} height={192} className="rounded-[var(--radius-inner)] bg-white" />
}
