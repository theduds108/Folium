"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NOME_PUBLICO, porDia } from "@/lib/novidades";
import { useNovidades } from "@/lib/novidades-vistas";

function dataLonga(iso: string) {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a!, (m ?? 1) - 1, d ?? 1).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

/** "Hoje", "Ontem" ou a data por extenso. */
function rotuloDia(iso: string) {
  const hoje = new Date();
  const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1);
  const p = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (iso === p(hoje)) return `Hoje, ${dataLonga(iso)}`;
  if (iso === p(ontem)) return `Ontem, ${dataLonga(iso)}`;
  return dataLonga(iso);
}

type Filtro = "todas" | "novas";

export function ListaNovidades() {
  const { lista, idsNovos, carregado, tipo, marcarTodasVistas } = useNovidades();
  // Guarda quais eram novas ao abrir, para destacar nesta visita mesmo depois de marcar como vistas.
  const [destacar, setDestacar] = useState<string[] | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todas");

  useEffect(() => {
    if (!carregado) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- guarda só uma vez, na chegada
    setDestacar((atual) => atual ?? idsNovos);
    marcarTodasVistas();
  }, [carregado, idsNovos, marcarTodasVistas]);

  const novasAoAbrir = destacar ?? [];
  if (!carregado || destacar === null) return <p className="suave" role="status">Carregando novidades…</p>;

  const visiveis = filtro === "novas" ? lista.filter((n) => novasAoAbrir.includes(n.id)) : lista;
  const grupos = porDia(visiveis);
  const n = novasAoAbrir.length;

  return (
    <>
      <div className="nv-resumo">
        <p role="status">
          {n > 0
            ? `${n === 1 ? "Uma novidade" : `${n} novidades`} desde a sua última visita.`
            : "Você está em dia: já viu todas as novidades."}
        </p>
        {n > 0 && (
          <div className="nv-filtros" role="group" aria-label="Mostrar">
            <button type="button" className={`nv-filtro${filtro === "todas" ? " ativo" : ""}`} aria-pressed={filtro === "todas"} onClick={() => setFiltro("todas")}>
              Todas
            </button>
            <button type="button" className={`nv-filtro${filtro === "novas" ? " ativo" : ""}`} aria-pressed={filtro === "novas"} onClick={() => setFiltro("novas")}>
              Só as novas ({n})
            </button>
          </div>
        )}
      </div>
      {!tipo && (
        <p className="nv-dica suave">
          Você está vendo as novidades para todos. <Link href="/entrar/" className="link-texto">Entre na sua conta</Link> para ver também as de alunos ou de contratantes.
        </p>
      )}

      {grupos.map((g) => (
        <section key={g.data} className="nv-dia" aria-labelledby={`nv-dia-${g.data}`}>
          <h2 id={`nv-dia-${g.data}`} className="nv-dia-titulo">
            <time dateTime={g.data}>{rotuloDia(g.data)}</time>
            <span className="nv-dia-conta">{g.itens.length === 1 ? "1 novidade" : `${g.itens.length} novidades`}</span>
          </h2>
          <ol className="nv-lista">
            {g.itens.map((item) => {
              const novo = novasAoAbrir.includes(item.id);
              return (
                <li key={item.id} className={`nv-item cartao${novo ? " nv-novo" : ""}`}>
                  {(novo || item.para !== "todos") && (
                    <div className="nv-meta">
                      {novo && <span className="nv-selo">Novo</span>}
                      {item.para !== "todos" && <span className="nv-publico">{NOME_PUBLICO[item.para]}</span>}
                    </div>
                  )}
                  <h3>{item.titulo}</h3>
                  <p>{item.texto}</p>
                  {item.link && (
                    <Link href={item.link.href} className="link-texto">
                      {item.link.rotulo}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}
