"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { TravaPremium } from "@/components/Area";
import { CopiarLink } from "@/components/CopiarLink";
import { ImgSegura } from "@/lib/arquivos";
import { MOSTRAR_EXEMPLOS } from "@/lib/config";
import { useConta } from "@/lib/conta";
import { bancoLigado } from "@/lib/supabase";
import { MATERIAS_EXEMPLO } from "@/lib/jornal";
import { lerMateria, type Materia } from "@/lib/repositorio";
import { Assinatura } from "../Materias";

export function MateriaPagina() {
  const id = useSearchParams().get("id") ?? "";
  const { conta, premium, carregando } = useConta();
  const [materia, setMateria] = useState<Materia | null | undefined>(undefined);
  const logada = !!conta;

  useEffect(() => {
    if (!logada || !id) return;
    const exemplo = MATERIAS_EXEMPLO.find((m) => m.id === id);
    if (exemplo) {
      // Mesma regra de /jornal: exemplos só enquanto não há matérias de verdade (Premium vê todos; grátis, o primeiro do seu tipo).
      const primeiro = MATERIAS_EXEMPLO.find((m) => m.publico === "todos" || m.publico === conta?.tipo);
      const liberado = premium || (primeiro?.id === exemplo.id && (MOSTRAR_EXEMPLOS || !bancoLigado));
      return setMateria(liberado ? exemplo : null);
    }
    lerMateria(id).then(setMateria);
  }, [id, logada, premium, conta?.tipo]);

  useEffect(() => {
    if (materia) document.title = `${materia.titulo} · Jornal do Fólium`;
  }, [materia]);

  if (carregando || (logada && id && materia === undefined)) return <div className="container pagina"><p className="suave">Carregando a matéria…</p></div>;

  const permitida = materia && (materia.publico === "todos" || materia.publico === conta?.tipo);
  return (
    <div className="container pagina pagina-estreita jornal-pagina-materia">
      <p><Link href="/jornal/" className="link-mao">← Voltar ao Jornal</Link></p>
      {materia && permitida ? (
        <article>
          {materia.imagem && <ImgSegura className="jornal-materia-imagem" src={materia.imagem} alt={materia.imagemAlt ?? ""} width={900} height={500} />}
          <span className="jornal-chapeu">{materia.editoria}</span>
          <h1>{materia.titulo}</h1>
          <p className="jornal-linha-fina">{materia.linhaFina}</p>
          <Assinatura m={materia} />
          {materia.texto.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
          <div style={{ maxWidth: 320, marginTop: 24 }}><CopiarLink /></div>
          <p className="ajuda">Quem recebe o link precisa ter conta no Fólium para ler.</p>
        </article>
      ) : (
        <>
          <h1 style={{ fontSize: "var(--t-tit-m)" }}>Matéria não encontrada</h1>
          <p className="suave">O link pode estar errado, a matéria pode ter sido retirada ou ser de outra edição do Jornal.</p>
          {!premium && (
            <TravaPremium titulo="Leia o Jornal inteiro" texto="Contas grátis leem as matérias de prévia. O Premium libera todas as matérias de cada edição." />
          )}
        </>
      )}
    </div>
  );
}
