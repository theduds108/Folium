"use client";

import { useState } from "react";
import { linkCurto } from "@/lib/link-curto";

/** Copia (ou compartilha) o link curto do portfólio (/p/<endereço>), para o currículo, o LinkedIn e clientes sem conta. */
export function CopiarLinkPublico({ slug }: { slug: string }) {
  const [copiado, setCopiado] = useState(false);
  const url = typeof window === "undefined" ? "" : linkCurto(slug);
  return (
    <div className="link-publico-linha">
      <code className="link-publico-url">{url.replace(/^https?:\/\//, "")}</code>
      <button
        type="button"
        className="botao botao-contorno botao-pequeno"
        onClick={async () => {
          try {
            if (navigator.share) {
              await navigator.share({ title: "Meu portfólio no Fólium", url });
              return;
            }
            await navigator.clipboard.writeText(url);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          } catch {
            /* cancelou */
          }
        }}
      >
        {copiado ? "Link copiado" : "Copiar link"}
      </button>
      <span className="visualmente-oculto" role="status" aria-live="polite">{copiado ? "Link público copiado." : ""}</span>
    </div>
  );
}
