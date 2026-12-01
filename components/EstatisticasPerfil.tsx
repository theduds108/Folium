"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { minhasEstatisticas, minhasEstatisticasSemanas, useVagasNovas, type Estatisticas, type SemanaVisitas } from "@/lib/negocios";

/** Números do portfólio no editor. Grátis vê as visitas do mês; o Premium vê o detalhe. */
export function EstatisticasPerfil() {
  const [e, setE] = useState<Estatisticas | null | undefined>(undefined);
  const [semanas, setSemanas] = useState<SemanaVisitas[] | null>(null);
  const novas = useVagasNovas();

  useEffect(() => {
    let ativo = true;
    minhasEstatisticas()
      .then((x) => ativo && setE(x))
      .catch(() => ativo && setE(null));
    return () => {
      ativo = false;
    };
  }, []);

  const premium = !!e?.premium;
  useEffect(() => {
    if (!premium) return;
    let ativo = true;
    minhasEstatisticasSemanas()
      .then((x) => ativo && setSemanas(x))
      .catch(() => ativo && setSemanas(null));
    return () => {
      ativo = false;
    };
  }, [premium]);

  if (e === undefined || e === null) return null;

  return (
    <div className="cartao estatisticas" aria-labelledby="estat-titulo">
      <strong id="estat-titulo">Seu portfólio em números</strong>
      <dl className="estatisticas-grade">
        <div><dt>Visitas em 30 dias</dt><dd>{e.visitas_30}</dd></div>
        <div><dt>Vagas em que você se interessou</dt><dd>{e.interesses}</dd></div>
        <div><dt>Convites recebidos</dt><dd>{e.convites}</dd></div>
        {e.premium && (
          <>
            <div><dt>Visitas em 7 dias</dt><dd>{e.visitas_7 ?? 0}</dd></div>
            <div><dt>Visitas de contratantes (30 dias)</dt><dd>{e.visitas_contratantes_30 ?? 0}</dd></div>
            <div><dt>Contratantes que te salvaram</dt><dd>{e.salvos ?? 0}</dd></div>
          </>
        )}
      </dl>
      {e.premium && semanas && semanas.length > 0 && <VisitasPorSemana semanas={semanas} />}
      {!e.premium && (
        <div className="previa-premium">
          <div className="previa-premium-borrada" aria-hidden="true">
            <VisitasPorSemana semanas={EXEMPLO_SEMANAS} exemplo />
          </div>
          <div className="previa-premium-aviso">
            <span className="trava-carimbo" aria-hidden="true">Premium</span>
            <strong>Veja suas visitas crescerem semana a semana</strong>
            <span className="suave">O desenho ao lado é só um exemplo, com números inventados. No Premium aparecem os seus, reais, com a parte que veio de contratantes.</span>
            <Link href="/planos" className="botao botao-contorno">Conhecer o Premium</Link>
          </div>
        </div>
      )}
      {!e.premium && (
        <p className="ajuda" style={{ margin: 0 }}>
          Com o <Link href="/planos">Premium</Link> você vê quantas visitas vieram de contratantes, quantos te salvaram e como as visitas evoluem semana a semana.
        </p>
      )}
      {novas > 0 && (
        <Link href="/oportunidades" className="estatisticas-novas">
          {novas === 1 ? "1 vaga nova" : `${novas} vagas novas`} na sua área →
        </Link>
      )}
    </div>
  );
}

function dataCurta(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** Barras das últimas 8 semanas, com a parte vinda de contratantes em cobre. Só números, nunca quem visitou. */
function VisitasPorSemana({ semanas, exemplo = false }: { semanas: SemanaVisitas[]; exemplo?: boolean }) {
  const maior = Math.max(1, ...semanas.map((s) => s.total));
  const soma = semanas.reduce((a, s) => a + s.total, 0);
  const deContratantes = semanas.reduce((a, s) => a + s.contratantes, 0);
  return (
    <div className="visitas-semanas">
      <strong className="visitas-semanas-titulo">Visitas por semana (últimas 8){exemplo ? " · exemplo" : ""}</strong>
      <ul className="visitas-semanas-barras" role="list">
        {semanas.map((s) => (
          <li key={s.ate} title={`${dataCurta(s.de)} a ${dataCurta(s.ate)}: ${s.total} visitas, ${s.contratantes} de contratantes`}>
            <span className="visitas-barra-numero">{s.total}</span>
            <span className="visitas-barra" style={{ height: `${Math.max(4, (s.total / maior) * 72)}px` }}>
              <span className="visitas-barra-contratantes" style={{ height: s.total ? `${(s.contratantes / s.total) * 100}%` : 0 }} />
            </span>
            <span className="visitas-barra-data">{dataCurta(s.ate)}</span>
          </li>
        ))}
      </ul>
      <p className="ajuda" style={{ margin: 0 }}>
        {soma === 0
          ? "Ainda sem visitas nestas 8 semanas."
          : `${soma} ${soma === 1 ? "visita" : "visitas"} no período, ${deContratantes} de contratantes (parte em cobre). A data é o último dia de cada semana.`}
      </p>
    </div>
  );
}

/** Números inventados, só para a prévia desfocada de quem é grátis. Sempre marcados como exemplo. */
const EXEMPLO_SEMANAS: SemanaVisitas[] = [3, 5, 4, 8, 7, 12, 10, 15].map((total, i) => ({
  de: `2026-01-${String(i * 3 + 1).padStart(2, "0")}`,
  ate: `2026-01-${String(i * 3 + 7).padStart(2, "0")}`,
  total,
  contratantes: Math.round(total / 3),
  colaboradores: 0,
}));
