"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { edicaoAtual } from "./jornal";

const CHAVE = "folium-jornal-visto";

/** Verdadeiro quando há edição nova do Jornal que esta pessoa ainda não abriu neste navegador. */
export function useJornalNovo(logado: boolean) {
  const noJornal = (usePathname() ?? "").startsWith("/jornal");
  const [novo, setNovo] = useState(false);

  useEffect(() => {
    const conferir = () => {
      try {
        setNovo(logado && localStorage.getItem(CHAVE) !== String(edicaoAtual().numero));
      } catch {
        setNovo(false);
      }
    };
    conferir();
    window.addEventListener("folium-jornal-visto", conferir);
    return () => window.removeEventListener("folium-jornal-visto", conferir);
  }, [logado]);

  return novo && !noJornal;
}
