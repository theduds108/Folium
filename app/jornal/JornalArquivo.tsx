"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useConta } from "@/lib/conta";
import { MOSTRAR_EXEMPLOS } from "@/lib/config";
import { MATERIAS_EXEMPLO, edicaoNumero, numeroDaMateria } from "@/lib/jornal";
import { listarMaterias, type Materia } from "@/lib/repositorio";
import { bancoLigado } from "@/lib/supabase";
import { Materias } from "./Materias";

/** Edição anterior do Jornal: as matérias publicadas naquela semana, para o tipo de conta de quem lê. */
export function JornalArquivo({ numero }: { numero: number }) {
  const { conta, premium, carregando } = useConta();
  const [materias, setMaterias] = useState<Materia[] | null>(null);
  const edicao = edicaoNumero(numero);
  const logada = !!conta;

  useEffect(() => {
    if (logada) listarMaterias(100).then(setMaterias);
  }, [logada]);

  if (carregando || !materias) return <div className="container pagina"><p className="suave">Carregando a edição…</p></div>;

  const tipo = conta?.tipo;
  const base = materias.length ? materias : MOSTRAR_EXEMPLOS || !bancoLigado ? MATERIAS_EXEMPLO : [];
  const daEdicao = base.filter((m) => numeroDaMateria(m.publicadaEm) === numero && (m.publico === "todos" || m.publico === tipo));

  return (
    <div className="container pagina jornal">
      <header className="jornal-cabeca">
        <div className="rotulos">
          <span>Edição nº {edicao.numero}</span>
          <span>Semana de {edicao.data}</span>
        </div>
        <h1 className="jornal-nome">Jornal do Fólium</h1>
        <div className="rotulos jornal-linha">
          <span>Arquivo</span>
          <span><Link href="/jornal/">Voltar à edição desta semana</Link></span>
        </div>
      </header>
      {daEdicao.length ? <Materias lista={daEdicao} /> : <p className="suave">Nenhuma matéria desta edição está aberta para a sua conta.</p>}
      {!premium && (
        <p className="ajuda">Contas do plano grátis leem as matérias marcadas como prévia. <Link href="/planos">Ver planos</Link></p>
      )}
    </div>
  );
}
