"use client";

import { useEffect, useState } from "react";
import { numerosParceria, type NumerosParceria } from "@/lib/negocios";

const ITENS: { chave: keyof NumerosParceria; rotulo: string }[] = [
  { chave: "alunos", rotulo: "universitários cadastrados" },
  { chave: "portfolios", rotulo: "portfólios publicados" },
  { chave: "trabalhos", rotulo: "trabalhos na vitrine" },
  { chave: "cursos", rotulo: "cursos representados" },
  { chave: "contratantes", rotulo: "contratantes cadastrados" },
  { chave: "visitas", rotulo: "visitas reais a portfólios" },
  { chave: "vagas", rotulo: "vagas aprovadas" },
];

/**
 * Totais da plataforma lidos na hora do banco (função numeros_parceria, só contagens).
 * Se o SQL ainda não rodou ou o banco não responde, o bloco some e a página segue só com a pesquisa.
 * Itens zerados não aparecem, para não mostrar "0 vagas" numa reunião.
 */
export function NumerosAoVivo() {
  const [n, setN] = useState<NumerosParceria | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let ativo = true;
    numerosParceria()
      .then((d) => { if (ativo) setN(d); })
      .catch(() => { if (ativo) setFalhou(true); });
    return () => { ativo = false; };
  }, []);

  if (falhou) return null;

  const hoje = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const visiveis = n ? ITENS.filter((i) => Number(n[i.chave]) > 0) : [];
  if (n && visiveis.length === 0) return null;

  return (
    <div className="pc-vivo">
      <p className="sb-quem">Na plataforma, hoje{n ? ` (${hoje})` : ""}</p>
      <ul className="pc-numeros" aria-busy={!n}>
        {n
          ? visiveis.map((i) => (
              <li key={i.chave}>
                <strong>{Number(n[i.chave]).toLocaleString("pt-BR")}</strong>
                <span>{i.rotulo}</span>
              </li>
            ))
          : ITENS.slice(0, 4).map((i) => (
              <li key={i.chave} className="pc-numero-esqueleto" aria-hidden="true">
                <strong>&nbsp;</strong>
                <span>{i.rotulo}</span>
              </li>
            ))}
      </ul>
      <p className="pc-nota">
        Contagem automática, sem as contas da equipe. Visita real = uma por pessoa por dia, sem contar o próprio dono.
      </p>
    </div>
  );
}
