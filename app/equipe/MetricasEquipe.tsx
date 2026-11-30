"use client";

import { useEffect, useState } from "react";
import { formatarData } from "@/lib/formato";
import { equipeMetricas, type Metricas, type SemanaMetrica } from "@/lib/negocios";

type Serie = { chave: keyof Omit<SemanaMetrica, "inicio" | "portfolios_visitados">; titulo: string; total: (m: Metricas) => number; nota: string };

const SERIES: Serie[] = [
  { chave: "alunos", titulo: "Cadastros de alunos", total: (m) => m.totais.alunos, nota: "Contas de universitários" },
  { chave: "contratantes", titulo: "Cadastros de contratantes", total: (m) => m.totais.contratantes, nota: "Empresas e pessoas que contratam" },
  { chave: "visitas", titulo: "Visitas a portfólios", total: (m) => m.totais.visitas, nota: "Só visitas reais: 1 por pessoa por dia, sem o dono nem a equipe" },
  { chave: "vagas", titulo: "Vagas publicadas", total: (m) => m.totais.vagas, nota: "Vagas aprovadas pela equipe" },
];

const dm = (iso: string) => formatarData(iso).slice(0, 5);

function Grafico({ semanas, serie }: { semanas: SemanaMetrica[]; serie: Serie }) {
  const max = Math.max(1, ...semanas.map((s) => s[serie.chave]));
  return (
    <div className="metrica-barras" role="img" aria-label={`${serie.titulo} por semana: ${semanas.map((s) => `${dm(s.inicio)}: ${s[serie.chave]}`).join("; ")}`}>
      {semanas.map((s) => (
        <div key={s.inicio} className="metrica-col" title={`Semana de ${formatarData(s.inicio)}: ${s[serie.chave]}`}>
          <span className="metrica-valor">{s[serie.chave] || ""}</span>
          <span className="metrica-barra" style={{ height: `${Math.max(s[serie.chave] ? 6 : 2, (s[serie.chave] / max) * 100)}%` }} />
          <span className="metrica-semana">{dm(s.inicio)}</span>
        </div>
      ))}
    </div>
  );
}

/** Adesão ao Fólium por semana, só números. Pensado para mostrar em reunião. */
export function MetricasEquipe() {
  const [m, setM] = useState<Metricas | null>(null);
  const [erro, setErro] = useState("");
  const [n, setN] = useState(12);

  useEffect(() => {
    let ativo = true;
    equipeMetricas(n)
      .then((d) => { if (ativo) { setM(d); setErro(""); } })
      .catch((e: Error) => { if (ativo) setErro(/function|schema cache|does not exist|PGRST202/i.test(e.message) ? "Falta rodar o SQL 20261130120000_equipe_metricas.sql no Supabase." : e.message); });
    return () => { ativo = false; };
  }, [n]);

  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (!m) return <p className="suave">Carregando…</p>;

  const soma = (k: SemanaMetrica["alunos"] extends number ? keyof SemanaMetrica : never) => m.semanas.reduce((t, s) => t + (s[k] as number), 0);
  const novos = soma("alunos") + soma("contratantes");

  return (
    <section className="metricas" aria-label="Métricas de adesão">
      <div className="metricas-topo">
        <p className="suave">
          Números reais da plataforma, sem contas da equipe. Cada barra é uma semana (começa na segunda).
          {m.totais.desde ? ` Visitas contadas desde ${formatarData(m.totais.desde)}.` : ""}
        </p>
        <label className="metricas-periodo">Período
          <select value={n} onChange={(e) => setN(Number(e.target.value))}>
            <option value={4}>4 semanas</option>
            <option value={8}>8 semanas</option>
            <option value={12}>12 semanas</option>
            <option value={26}>26 semanas</option>
          </select>
        </label>
      </div>

      <dl className="metricas-totais">
        {SERIES.map((s) => (
          <div key={s.chave}>
            <dt>{s.titulo}</dt>
            <dd>{s.total(m)}</dd>
            <span className="suave">{soma(s.chave)} nas últimas {n} semanas</span>
          </div>
        ))}
        <div><dt>Portfólios publicados</dt><dd>{m.totais.portfolios}</dd><span className="suave">{m.totais.trabalhos} trabalhos postados</span></div>
        <div><dt>Contas novas no período</dt><dd>{novos}</dd><span className="suave">alunos + contratantes</span></div>
      </dl>

      <div className="metricas-graficos">
        {SERIES.map((s) => (
          <article key={s.chave} className="cartao metrica-cartao">
            <h2>{s.titulo}</h2>
            <p className="suave">{s.nota}</p>
            <Grafico semanas={m.semanas} serie={s} />
          </article>
        ))}
      </div>
    </section>
  );
}
