"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { linkPerfil } from "@/lib/data";
import {
  NOME_RESULTADO_EMPRESA,
  NOME_STATUS,
  abrirCandidatos,
  mudarCandidatura,
  type Candidato,
  type ResultadoCandidatura,
  type StatusCandidatura,
} from "@/lib/candidaturas";

type Acao = { rotulo: string; status: Exclude<StatusCandidatura, "enviada">; resultado?: ResultadoCandidatura };

/** O que a empresa pode fazer em cada etapa. O encerramento tem motivos prontos, sem texto livre. */
function acoes(c: Candidato): Acao[] {
  if (c.status === "encerrada")
    return [{ rotulo: "Reabrir (em processo)", status: "em_processo" }];
  if (c.status === "em_processo") return [];
  return [{ rotulo: "Colocar em processo", status: "em_processo" }];
}

const ENCERRAR: Acao[] = (["selecionada", "nao_selecionada", "vaga_encerrada"] as const).map((r) => ({
  rotulo: NOME_RESULTADO_EMPRESA[r],
  status: "encerrada",
  resultado: r,
}));

/** Lista de candidatos de uma vaga, com o status de cada um. Abrir marca os novos como vistos. */
export function CandidatosVaga({ vagaId, total }: { vagaId: string; total: number }) {
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState<Candidato[] | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState("");

  useEffect(() => {
    if (!aberto) return;
    let ativo = true;
    setErro("");
    abrirCandidatos(vagaId)
      .then((l) => ativo && setLista(l))
      .catch((e) => ativo && (setErro((e as Error).message), setLista([])));
    return () => {
      ativo = false;
    };
  }, [aberto, vagaId]);

  if (total === 0) return null;

  const mudar = async (c: Candidato, a: Acao) => {
    setErro("");
    setOcupado(c.perfil_id);
    try {
      await mudarCandidatura(vagaId, c.perfil_id, a.status, a.resultado ?? null);
      setLista((l) =>
        (l ?? []).map((x) => (x.perfil_id === c.perfil_id ? { ...x, status: a.status, resultado: a.resultado ?? null, status_em: new Date().toISOString() } : x)),
      );
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado("");
    }
  };

  return (
    <div className="candidatos-vaga">
      <button type="button" className="link-mao" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        {aberto ? "Esconder candidatos" : total === 1 ? "Ver 1 candidato" : `Ver ${total} candidatos`}
      </button>
      {aberto && (
        <div>
          {erro && <p className="erro" role="alert">{erro}</p>}
          {lista === null ? (
            <p className="suave">Carregando…</p>
          ) : lista.length === 0 && !erro ? (
            <p className="suave">Nenhum candidato com portfólio no ar agora.</p>
          ) : (
            <ul className="lista-candidatos">
              {lista.map((c) => (
                <li key={c.perfil_id}>
                  <div className="candidato-dados">
                    <strong>{c.nome}</strong>
                    <span className="suave"> · {c.curso}{c.semestre ? `, ${c.semestre}º semestre` : ""}</span>
                    <div>
                      <span className={`status status-cand status-cand-${c.status}${c.resultado ? ` status-cand-${c.resultado}` : ""}`}>
                        {c.status === "encerrada" && c.resultado ? NOME_RESULTADO_EMPRESA[c.resultado].replace("Encerrada: ", "Encerrada, ") : NOME_STATUS[c.status].replace(" pela empresa", "")}
                      </span>{" "}
                      <Link href={linkPerfil({ slug: c.slug, real: true })} className="link-denuncia">Abrir portfólio</Link>
                    </div>
                  </div>
                  <div className="candidato-acoes">
                    {acoes(c).map((a) => (
                      <button key={a.rotulo} type="button" className="botao botao-contorno botao-pequeno" disabled={ocupado === c.perfil_id} onClick={() => mudar(c, a)}>
                        {a.rotulo}
                      </button>
                    ))}
                    {c.status !== "encerrada" && (
                      <details className="candidato-encerrar">
                        <summary className="link-denuncia">Encerrar…</summary>
                        <div className="candidato-encerrar-opcoes">
                          {ENCERRAR.map((a) => (
                            <button key={a.rotulo} type="button" className="botao botao-contorno botao-pequeno" disabled={ocupado === c.perfil_id} onClick={() => mudar(c, a)}>
                              {a.rotulo}
                            </button>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
