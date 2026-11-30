"use client";

import { useSearchParams } from "next/navigation";
import { edicaoAtual } from "@/lib/jornal";
import { JornalArquivo } from "./JornalArquivo";
import { JornalEdicao } from "./JornalEdicao";

/** /jornal/ é a edição da semana; /jornal/?edicao=3 abre uma edição anterior. */
export function JornalRota() {
  const pedida = Number(useSearchParams().get("edicao"));
  const atual = edicaoAtual().numero;
  if (Number.isInteger(pedida) && pedida >= 1 && pedida < atual) return <JornalArquivo numero={pedida} />;
  return <JornalEdicao />;
}
