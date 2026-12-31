import { useMemo } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { qrPath } from "../lib/qr-matrix";

export function Qr({ value, size }: { value: string; size: number }) {
  const { size: n, d } = useMemo(() => qrPath(value), [value]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityLabel="Ticket QR code">
      <Rect width={n} height={n} fill="#ffffff" />
      <Path d={d} fill="#000000" />
    </Svg>
  );
}
