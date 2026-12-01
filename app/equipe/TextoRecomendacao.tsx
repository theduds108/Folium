"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { equipeVerRecomendacao } from "@/lib/recomendacoes";

/** Mostra, na aba de denúncias, o texto da recomendação denunciada e de quem é o portfólio. */
export function TextoRecomendacao({ id }: { id: string }) {
  const [r, setR] = useState<Awaited<ReturnType<typeof equipeVerRecomendacao>> | undefined>(undefined);
  useEffect(() => {
    let ativo = true;
    equipeVerRecomendacao(id).then((x) => {
      if (ativo) setR(x);
    });
    return () => {
      ativo = false;
    };
  }, [id]);
  if (r === undefined) return <>Recomendação: carregando…</>;
  if (!r) return <>Recomendação não encontrada (talvez já removida).</>;
  return (
    <>
      Recomendação no portfólio de <Link href={`/perfil/?u=${r.aluno_slug}`}>{r.aluno_nome}</Link>, escrita por {r.autor_nome}
      {r.autor_cargo ? ` (${r.autor_cargo})` : ""}. Situação: {r.status}.
      {r.texto && <span className="equipe-texto" style={{ display: "block", marginTop: 6 }}>“{r.texto}”</span>}
    </>
  );
}
