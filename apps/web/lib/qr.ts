import QRCode from "qrcode";
import { qrPayload } from "@seatsense/core";

/** Server-rendered QR as an SVG string, holding the signed ticket payload. */
export async function qrSvg(code: string): Promise<string> {
  return QRCode.toString(qrPayload(code), { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });
}
