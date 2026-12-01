"use client";

import { useCallback, useEffect, useState } from "react";
import { FolhaMarca } from "@/components/Marca";
import { formatarData } from "@/lib/formato";
import {
  equipeExcluirPesquisa,
  equipePesquisas,
  equipePublicarDepoimento,
  resumirPesquisas,
  type PesquisaEquipe,
} from "@/lib/pesquisa";

type Filtro = "todas" | "colaborador" | "contratante" | "depoimentos";

const umaCasa = (n: number | null) => (n === null ? "–" : n.toFixed(1).replace(".", ","));

/** Respostas da pesquisa de satisfação: resumo em números, comentários e depoimentos para publicar. */
export function PesquisaEquipe() {
  const [lista, setLista] = useState<PesquisaEquipe[] | null | undefined>(undefined);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let ativo = true;
    equipePesquisas()
      .then((d) => { if (ativo) { setLista(d); setErro(""); } })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [versao]);

  const fazer = async (acao: () => Promise<void>, ok: string) => {
    setAviso("");
    try {
      await acao();
      setAviso(ok);
      recarregar();
    } catch (e) {
      setAviso((e as Error).message);
    }
  };

  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (lista === undefined) return <p className="suave">Carregando…</p>;
  if (lista === null) return <p className="erro" role="alert">Falta rodar o SQL 20261130180000_pesquisa_satisfacao.sql no Supabase.</p>;

  const r = resumirPesquisas(lista);
  const visiveis = lista.filter((p) =>
    filtro === "todas" ? true : filtro === "depoimentos" ? p.autoriza_depoimento : p.tipo_conta === filtro,
  );
  const FILTROS: { id: Filtro; rotulo: string; n: number }[] = [
    { id: "todas", rotulo: "Todas", n: r.n },
    { id: "colaborador", rotulo: "Alunos", n: r.alunos },
    { id: "contratante", rotulo: "Contratantes", n: r.contratantes },
    { id: "depoimentos", rotulo: "Depoimentos autorizados", n: r.autorizados },
  ];

  return (
    <section className="equipe-lista pesquisa-equipe" aria-label="Pesquisa de satisfação">
      <p className="visualmente-oculto" role="status" aria-live="polite">{aviso}</p>
      {aviso && <p className="aviso" role="status">{aviso}</p>}

      <aside className="pesquisa-nota" aria-label="Como funciona">
        <strong>Como funciona</strong>
        <ul>
          <li>Cada conta responde no máximo 1 vez a cada 30 dias.</li>
          <li>Só dá para publicar comentário que a pessoa autorizou como depoimento.</li>
          <li>Quem escreveu pode retirar a autorização, e o depoimento sai do site na hora.</li>
        </ul>
      </aside>

      <dl className="pesquisa-numeros">
        <div className="pesquisa-numero">
          <dt>Respostas</dt>
          <dd>{r.n}</dd>
          <span>{r.alunos} {r.alunos === 1 ? "aluno" : "alunos"} · {r.contratantes} {r.contratantes === 1 ? "contratante" : "contratantes"}</span>
        </div>
        <div className="pesquisa-numero">
          <dt>Experiência</dt>
          <dd>{umaCasa(r.nota)}<small>/5</small></dd>
          <span>média das notas</span>
        </div>
        <div className="pesquisa-numero">
          <dt>Recomendação (NPS)</dt>
          <dd>{r.nps === null ? "–" : r.nps > 0 ? `+${r.nps}` : r.nps}</dd>
          <span>
            {r.promotores} promotores · {r.neutros} neutros · {r.detratores} detratores
          </span>
        </div>
        <div className="pesquisa-numero">
          <dt>Facilidade</dt>
          <dd>{umaCasa(r.facilidade)}<small>/5</small></dd>
          <span>média de quem respondeu</span>
        </div>
        <div className="pesquisa-numero">
          <dt>Depoimentos</dt>
          <dd>{r.autorizados}</dd>
          <span>autorizados · {r.publicados} na página inicial</span>
        </div>
      </dl>

      {r.maisAjudou.length > 0 && (
        <div className="cartao pesquisa-ajudou">
          <h2 className="pesquisa-subtitulo">O que mais ajudou</h2>
          <ul>
            {r.maisAjudou.map(([o, n]) => (
              <li key={o}>
                <span>{o}</span>
                <span className="pesquisa-ajudou-barra" style={{ width: `${(n / r.n) * 100}%` }} aria-hidden="true" />
                <strong>{n}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="equipe-filtro-chips pesquisa-filtros" role="group" aria-label="Mostrar">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" className={filtro === f.id ? "chip-filtro ativo" : "chip-filtro"} aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
            {f.rotulo} <span className="chip-contagem">{f.n}</span>
          </button>
        ))}
      </div>

      {!visiveis.length && (
        <div className="pesquisa-vazio">
          <FolhaMarca tamanho={44} cor="var(--verde-folio)" />
          <p className="pesquisa-vazio-titulo">{r.n === 0 ? "Ainda não chegou nenhuma resposta." : "Nenhuma resposta neste filtro."}</p>
          <p className="suave">
            {r.n === 0
              ? "Quando alunos e contratantes responderem a pesquisa rápida, os números e os comentários aparecem aqui. O convite fica no painel do contratante e no editor do portfólio."
              : "Escolha outro filtro para ver as demais respostas."}
          </p>
        </div>
      )}
      {visiveis.map((p) => (
        <article key={p.id} className="cartao equipe-item">
          <div className="combinado-topo">
            <span className="selo-status">{p.tipo_conta === "contratante" ? "contratante" : "aluno"}</span>
            <span className="suave">
              {formatarData(p.criado_em.slice(0, 10))} · experiência {p.nota}/5 · recomenda {p.recomenda}/10
              {p.facilidade ? ` · facilidade ${p.facilidade}/5` : ""}
            </span>
          </div>
          {p.mais_ajudou && <p className="suave" style={{ margin: 0 }}>Mais ajudou: <strong>{p.mais_ajudou}</strong></p>}
          {p.melhorar && <p className="equipe-texto"><strong>O que melhorar:</strong> {p.melhorar}</p>}
          {p.comentario && <blockquote className="pesquisa-citacao">“{p.comentario}”</blockquote>}
          {p.comentario && (
            <p className="ajuda" style={{ margin: 0 }}>
              {p.autoriza_depoimento
                ? `Autorizou como depoimento ${p.assinatura === "nome" ? "com o nome" : "sem o nome"}.${p.publicado_em ? ` Na página inicial desde ${formatarData(p.publicado_em.slice(0, 10))}.` : ""}`
                : "Não autorizou usar como depoimento: fica só com a equipe."}
            </p>
          )}
          {excluindo === p.id ? (
            <div className="equipe-confirmar" role="group" aria-label="Confirmar exclusão">
              <p>Excluir esta resposta? Ela some do painel, do resumo e da página inicial, e não dá para desfazer.</p>
              <div className="combinado-acoes">
                <button type="button" className="botao botao-perigo botao-pequeno" onClick={() => { setExcluindo(null); fazer(() => equipeExcluirPesquisa(p.id), "Resposta excluída."); }}>
                  Sim, excluir
                </button>
                <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => setExcluindo(null)} autoFocus>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="combinado-acoes">
              {p.autoriza_depoimento && p.comentario && (
                p.publicado_em ? (
                  <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => fazer(() => equipePublicarDepoimento(p.id, false), "Depoimento tirado da página inicial.")}>
                    Tirar da página inicial
                  </button>
                ) : (
                  <button type="button" className="botao botao-primario botao-pequeno" onClick={() => fazer(() => equipePublicarDepoimento(p.id, true), "Depoimento publicado na página inicial.")}>
                    Publicar na página inicial
                  </button>
                )
              )}
              <button type="button" className="botao botao-contorno botao-perigo botao-pequeno" onClick={() => setExcluindo(p.id)}>Excluir</button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
