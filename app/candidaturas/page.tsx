"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Area } from "@/components/Area";
import { CabecalhoArquivo } from "@/components/CabecalhoArquivo";
import { desmarcarInteresse } from "@/lib/repositorio";
import {
  ETAPAS,
  NOME_RESULTADO_ALUNO,
  NOME_STATUS,
  minhasCandidaturas,
  verMinhasCandidaturas,
  type MinhaCandidatura,
} from "@/lib/candidaturas";
import { useSessao } from "@/lib/sessao";

/** Minhas candidaturas: o aluno acompanha cada vaga em que se candidatou. */
export default function Candidaturas() {
  return (
    <Area tipo="colaborador">
      {() => (
        <div className="container pagina">
          <CabecalhoArquivo
            rotulo="Acompanhe cada vaga"
            titulo="Minhas candidaturas"
            descricao="Cada candidatura mostra em que pé está: enviada, vista pela empresa, em processo ou encerrada. O status é atualizado pela empresa."
          />
          <ListaCandidaturas />
        </div>
      )}
    </Area>
  );
}

function ListaCandidaturas() {
  const { usuario } = useSessao();
  const [lista, setLista] = useState<MinhaCandidatura[] | null>(null);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    setErro("");
    minhasCandidaturas()
      .then((l) => {
        if (!ativo) return;
        setLista(l);
        // Abriu a lista: as mudanças de status já foram vistas (a bolinha do menu some).
        if (l.some((c) => c.novidade)) verMinhasCandidaturas();
      })
      .catch((e) => ativo && (setErro((e as Error).message), setLista([])));
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  const retirar = async (c: MinhaCandidatura) => {
    if (!usuario) return;
    setErro("");
    try {
      await desmarcarInteresse(c.oportunidade_id, usuario.id);
      setLista((l) => (l ?? []).filter((x) => x.oportunidade_id !== c.oportunidade_id));
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  if (lista === null) return <p className="suave">Carregando…</p>;

  return (
    <div className="arquivo-resultados">
      {erro && (
        <p className="erro" role="alert">
          {erro}{" "}
          <button type="button" className="link-denuncia" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</button>
        </p>
      )}
      {lista.length === 0 ? (
        <div className="cartao vazio">
          <h3>Você ainda não se candidatou a nenhuma vaga</h3>
          <p className="suave">No mural, toque em “Candidatar-me com um clique”. A empresa recebe o portfólio que você já montou.</p>
          <Link href="/oportunidades" className="botao botao-primario">Ver oportunidades</Link>
        </div>
      ) : (
        <ul className="lista-candidaturas">
          {lista.map((c) => (
            <li key={c.oportunidade_id} className="cartao bloco candidatura">
              <div className="candidatura-topo">
                <div>
                  <h3 style={{ margin: 0 }}>{c.titulo}</h3>
                  <p className="suave" style={{ margin: 0 }}>{c.empresa} · {c.tipo} · {c.cidade}</p>
                </div>
                <span className={`status status-cand status-cand-${c.status}${c.resultado ? ` status-cand-${c.resultado}` : ""}`}>
                  {c.status === "encerrada" && c.resultado === "selecionada" ? "Escolhido" : NOME_STATUS[c.status]}
                </span>
              </div>
              <Linha status={c} />
              <p style={{ margin: 0 }}>
                {c.status === "encerrada" && c.resultado
                  ? NOME_RESULTADO_ALUNO[c.resultado]
                  : ETAPAS.find((e) => e.status === c.status)?.explica}
                {c.novidade && <span className="selo-novas" style={{ marginLeft: 8 }}>Novo</span>}
              </p>
              {c.contato && c.status !== "encerrada" && (
                <p className="ajuda" style={{ margin: 0 }}>Contato da empresa: <strong>{c.contato}</strong></p>
              )}
              {c.status === "encerrada" && c.resultado === "selecionada" && c.contato && (
                <p className="salvo" style={{ margin: 0 }}>Fale com a empresa: <strong>{c.contato}</strong></p>
              )}
              <p className="ajuda" style={{ margin: 0 }}>
                Candidatura enviada em {new Date(c.criado_em).toLocaleDateString("pt-BR")}
                {c.status !== "enviada" && <> · atualizada em {new Date(c.status_em).toLocaleDateString("pt-BR")}</>}
                {c.status !== "encerrada" && (
                  <> · <button type="button" className="link-denuncia" onClick={() => retirar(c)}>retirar candidatura</button></>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Linha das quatro etapas. Texto sempre escrito: a cor sozinha não diz nada. */
function Linha({ status }: { status: MinhaCandidatura }) {
  const atual = ETAPAS.findIndex((e) => e.status === status.status);
  return (
    <ol className="etapas-candidatura" aria-label="Etapas da candidatura">
      {ETAPAS.map((e, i) => (
        <li key={e.status} className={i < atual ? "feita" : i === atual ? "atual" : ""} aria-current={i === atual ? "step" : undefined}>
          <span className="etapa-marca" aria-hidden="true">{i < atual ? "✓" : i + 1}</span>
          <span>{e.rotulo}</span>
        </li>
      ))}
    </ol>
  );
}
