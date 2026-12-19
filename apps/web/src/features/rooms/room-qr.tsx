import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { joinUrl } from "./use-room";

export function RoomQr({ code, size = 180, className }: { code: string; size?: number; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(joinUrl(code), { margin: 1, width: size * 2, color: { dark: "#05070b", light: "#ffffff" } })
      .then((url) => { if (active) setSrc(url); });
    return () => { active = false; };
  }, [code, size]);
  return <div className={cn("inline-flex flex-col items-center gap-2 rounded-2xl bg-white p-3 text-black", className)}>
    {src ? <img src={src} width={size} height={size} alt={`QR code to join room ${code}`} /> : <div style={{ width: size, height: size }} />}
    <span className="font-mono text-lg font-bold tracking-[0.3em]">{code}</span>
  </div>;
}
