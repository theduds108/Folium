"use client";

import qrcode from "qrcode-generator";
import { useMemo } from "react";

/** QR code em SVG (desenhado aqui, sem serviço de fora), usado no PDF do portfólio. */
export function QrCode({ texto, tamanho = 96, className }: { texto: string; tamanho?: number; className?: string }) {
  const { n, caminho } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(texto);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (qr.isDark(l, c)) d += `M${c + 2} ${l + 2}h1v1h-1z`;
    return { n: n + 4, caminho: d };
  }, [texto]);
  return (
    <svg className={className} width={tamanho} height={tamanho} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={`QR code para ${texto}`} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={caminho} fill="#2f3e2a" />
    </svg>
  );
}
