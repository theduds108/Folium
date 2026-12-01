"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CabecalhoArquivo } from "@/components/CabecalhoArquivo";
import { useSessao } from "@/lib/sessao";
import { formatarData } from "@/lib/formato";
import {
  equipeAprovarContratante,
  equipeDados,
  equipeExcluirFeedback,
  equipeMudarPlano,
  equipeMudarVaga,
  equipeResolverDenuncia,
  equipeTirarPerfil,
  type ContaEquipe,
  type DenunciaEquipe,
  type FeedbackEquipe,
  type VagaEquipe,
} from "@/lib/negocios";
import { atrasada, equipeOcorrencias, type HistoricoOcorrencia, type Ocorrencia } from "@/lib/seguranca";
import { SegurancaEquipe } from "./SegurancaEquipe";
import { MetricasEquipe } from "./MetricasEquipe";
import { PesquisaEquipe } from "./PesquisaEquipe";
import { JornalEquipe } from "./JornalEquipe";
import { ParceirasEquipe } from "./ParceirasEquipe";
import { NovidadesEquipe } from "./NovidadesEquipe";
import { TextoRecomendacao } from "./TextoRecomendacao";
import { equipeRemoverRecomendacao } from "@/lib/recomendacoes";

type Dados = {
  vagas: VagaEquipe[]; denuncias: DenunciaEquipe[]; feedbacks: FeedbackEquipe[]; contas: ContaEquipe[];
  /** null = SQL de segurança (12/11 à tarde) ainda não rodado. */
  ocorrencias: Ocorrencia[] | null; historico: HistoricoOcorrencia[];
};
type Aba = "metricas" | "seguranca" | "vagas" | "contratantes" | "denuncias" | "feedbacks" | "pesquisa" | "jornal" | "parceiras" | "novidades" | "planos";

const dia = (iso: string) => formatarData(iso.slice(0, 10));

/**
 * Painel interno: o que antes era feito no Table Editor do Supabase.
 * Só funciona para quem está na tabela "equipe" (as regras do banco barram o resto).
 */
export function PainelEquipe() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState("");
  const [negado, setNegado] = useState(false);
  const [aba, setAba] = useState<Aba | null>(null);
  const [versao, setVersao] = useState(0);
  /** Resultado da última ação (ex.: "Premium liberado."). Sucesso some sozinho; erro fica até fechar ou trocar de aba. */
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
  /** Feedback com a pergunta "Excluir?" aberta no próprio cartão. */
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let ativo = true;
    Promise.all([equipeDados(), equipeOcorrencias().catch(() => null)])
      .then(([d, s]) => {
        if (!ativo) return;
        setDados({ ...d, ocorrencias: s?.ocorrencias ?? null, historico: s?.historico ?? [] });
        setErro("");
        // Na primeira carga, pedido de ajuda aberto ou prazo vencido abre a aba Segurança. Depois, a aba fica onde está.
        const urgente = (s?.ocorrencias ?? []).some((o) => o.status !== "resolvida" && o.status !== "arquivada" && (o.urgente || atrasada(o)));
        setAba((atual) => atual ?? (urgente ? "seguranca" : "vagas"));
      })
      .catch((e: Error) => {
        if (!ativo) return;
        if (/equipe|permission|42501/i.test(e.message)) setNegado(true);
        else setErro(e.message);
      });
    return () => {
      ativo = false;
    };
  }, [versao]);

  useEffect(() => {
    if (!aviso || aviso.erro) return;
    const t = window.setTimeout(() => setAviso(null), 5000);
    return () => window.clearTimeout(t);
  }, [aviso]);

  const fazer = async (acao: () => Promise<void>, ok: string) => {
    setAviso(null);
    try {
      await acao();
      setAviso({ texto: ok, erro: false });
      recarregar();
    } catch (e) {
      setAviso({ texto: (e as Error).message, erro: true });
    }
  };

  if (negado)
    return (
      <div className="container">
        <div className="cartao pagina-estreita">
          <h1 style={{ fontSize: "var(--t-tit-m)" }}>Área só da equipe</h1>
          <p className="suave">Esta página é usada pela equipe do Fólium para aprovar vagas e cuidar de denúncias.</p>
          <Link href="/" className="botao botao-primario" style={{ width: "100%" }}>Voltar ao início</Link>
        </div>
      </div>
    );

  const pendentes = dados?.vagas.filter((v) => v.status === "pendente") ?? [];
  const abertas = dados?.denuncias.filter((d) => !d.resolvida) ?? [];
  const pedidos = dados?.contas.filter((c) => c.plano_pedido && c.plano === "gratis") ?? [];
  // aprovada_em ausente = SQL de 12/11 ainda não rodado: ninguém aparece como "em análise".
  const contratantes = dados?.contas.filter((c) => c.tipo === "contratante" && c.aprovada_em !== undefined) ?? [];
  const emAnalise = contratantes.filter((c) => !c.aprovada_em);
  const segurancaAbertas = dados?.ocorrencias?.filter((o) => o.status !== "resolvida" && o.status !== "arquivada") ?? [];
  // Pedido de ajuda aberto ou prazo vencido: a aba Segurança abre primeiro.
  const segurancaUrgente = segurancaAbertas.some((o) => o.urgente || atrasada(o));
  const abaAtual: Aba = aba ?? "vagas";
  const ABAS: { id: Aba; rotulo: string; n?: number }[] = [
    { id: "metricas", rotulo: "Métricas" },
    { id: "seguranca", rotulo: segurancaUrgente ? "Segurança ⚠" : "Segurança", n: segurancaAbertas.length },
    { id: "vagas", rotulo: "Vagas", n: pendentes.length },
    { id: "contratantes", rotulo: "Contratantes", n: emAnalise.length },
    { id: "denuncias", rotulo: "Perfis e vagas denunciados", n: abertas.length },
    { id: "feedbacks", rotulo: "Feedbacks" },
    { id: "pesquisa", rotulo: "Pesquisa de satisfação" },
    { id: "jornal", rotulo: "Jornal" },
    { id: "parceiras", rotulo: "Empresas parceiras" },
    { id: "novidades", rotulo: "Novidades do app" },
    { id: "planos", rotulo: "Planos", n: pedidos.length },
  ];

  return (
    <div className="container pagina equipe">
      <CabecalhoArquivo rotulo="Só a equipe vê" titulo="Painel da equipe" descricao="Responder pedidos de ajuda e denúncias, aprovar vagas e contratantes, ler feedbacks e a pesquisa de satisfação, cuidar das empresas parceiras, publicar novidades do app e liberar o Premium." />
      {erro && (
        <p className="erro" role="alert">{erro} <button type="button" className="link-texto" onClick={recarregar}>Tentar de novo</button></p>
      )}
      <div className="abas-equipe" role="tablist" aria-label="Seções do painel">
        {ABAS.map((a) => (
          <button key={a.id} type="button" role="tab" aria-selected={abaAtual === a.id} className={abaAtual === a.id ? "aba-equipe ativa" : "aba-equipe"} onClick={() => { setAba(a.id); setAviso(null); }}>
            {a.rotulo}{a.n ? <span className="selo-novas">{a.n}</span> : null}
          </button>
        ))}
      </div>
      <p className="visualmente-oculto" role="status" aria-live="polite">{aviso?.texto ?? ""}</p>
      {aviso && (
        <div className={aviso.erro ? "aviso aviso-painel erro-painel" : "aviso aviso-painel"}>
          <span>{aviso.texto}</span>
          <button type="button" className="aviso-painel-fechar" onClick={() => setAviso(null)} aria-label="Fechar aviso">×</button>
        </div>
      )}
      {!dados && !erro && <p className="suave">Carregando…</p>}

      {dados && abaAtual === "metricas" && <MetricasEquipe />}

      {dados && abaAtual === "pesquisa" && <PesquisaEquipe />}

      {dados && abaAtual === "jornal" && <JornalEquipe />}

      {dados && abaAtual === "parceiras" && <ParceirasEquipe />}

      {dados && abaAtual === "novidades" && <NovidadesEquipe />}

      {dados && abaAtual === "seguranca" && (
        <SegurancaEquipe ocorrencias={dados.ocorrencias} historico={dados.historico} contas={dados.contas} fazer={fazer} />
      )}

      {dados && abaAtual === "vagas" && (
        <section className="equipe-lista" aria-label="Vagas">
          {!dados.vagas.length && <p className="suave">Nenhuma vaga ainda.</p>}
          {[...pendentes, ...dados.vagas.filter((v) => v.status !== "pendente")].map((v) => (
            <article key={v.id} className="cartao equipe-item">
              <div className="combinado-topo">
                <span className={`selo-status selo-${v.status === "aprovada" ? "aceito" : v.status === "recusada" ? "recusado" : "proposto"}`}>{v.status}</span>
                <span className="suave">{dia(v.criada_em)}</span>
              </div>
              <h2>{v.titulo}</h2>
              <p className="suave">{[v.empresa, v.tipo, v.servico, v.cidade, v.orcamento || "a combinar"].join(" · ")}</p>
              <p className="equipe-texto">{v.descricao}</p>
              <p className="ajuda">Contato: {v.contato}</p>
              <div className="combinado-acoes">
                {v.status !== "aprovada" && (
                  <button type="button" className="botao botao-primario botao-pequeno" onClick={() => fazer(() => equipeMudarVaga(v.id, "aprovada"), "Vaga aprovada: já está no mural.")}>Aprovar</button>
                )}
                {v.status !== "recusada" && (
                  <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => fazer(() => equipeMudarVaga(v.id, "recusada"), "Vaga recusada: saiu do mural.")}>Recusar</button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {dados && abaAtual === "contratantes" && (
        <section className="equipe-lista" aria-label="Contratantes">
          <p className="suave" style={{ margin: 0 }}>
            Contratante em análise vê os portfólios, mas não vê WhatsApp, e-mail, currículo nem certificados dos alunos, e não manda convites nem propostas. Confira se a empresa ou pessoa existe antes de aprovar.
          </p>
          {!contratantes.length && <p className="suave">Nenhum contratante ainda (ou o SQL de 12/11 ainda não foi rodado).</p>}
          {[...emAnalise, ...contratantes.filter((c) => c.aprovada_em)].map((c) => {
            const nome = c.empresa || c.nome || (c.email ?? "").split("@")[0] || "Conta sem nome";
            return (
              <article key={c.id} className="cartao equipe-item">
                <div className="combinado-topo">
                  <span className={`selo-status ${c.aprovada_em ? "selo-aceito" : "selo-proposto"}`}>{c.aprovada_em ? "aprovado" : "em análise"}</span>
                  {c.criada_em && <span className="suave">desde {dia(c.criada_em)}</span>}
                </div>
                <h2>{nome}</h2>
                <p className="suave">{[c.nome !== nome ? c.nome : "", c.email].filter(Boolean).join(" · ")}</p>
                <div className="combinado-acoes">
                  {c.aprovada_em ? (
                    <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => { if (window.confirm(`Voltar ${nome} para análise? Os contatos dos alunos somem para essa conta na hora.`)) fazer(() => equipeAprovarContratante(c.id, false), "Contratante voltou para análise."); }}>
                      Voltar para análise
                    </button>
                  ) : (
                    <button type="button" className="botao botao-primario botao-pequeno" onClick={() => fazer(() => equipeAprovarContratante(c.id, true), "Contratante aprovado: já vê os contatos dos alunos.")}>
                      Aprovar
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {dados && abaAtual === "denuncias" && (
        <section className="equipe-lista" aria-label="Denúncias">
          {!dados.denuncias.length && <p className="suave">Nenhuma denúncia.</p>}
          {dados.denuncias.map((d) => (
            <article key={d.id} className={d.resolvida ? "cartao equipe-item resolvida" : "cartao equipe-item"}>
              <div className="combinado-topo">
                <span className={`selo-status ${d.resolvida ? "selo-aceito" : "selo-recusado"}`}>{d.resolvida ? "resolvida" : "aberta"}</span>
                <span className="suave">{dia(d.criada_em)}</span>
              </div>
              <h2>{d.motivo}</h2>
              <p className="suave">
                {d.alvo_tipo === "perfil" ? (
                  <>Portfólio: <Link href={`/perfil/?u=${d.alvo}`}>{d.alvo}</Link></>
                ) : d.alvo_tipo === "recomendacao" ? (
                  <TextoRecomendacao id={d.alvo} />
                ) : (
                  <>Vaga: {dados.vagas.find((v) => v.id === d.alvo)?.titulo ?? d.alvo}</>
                )}
              </p>
              {d.detalhes && <p className="equipe-texto">{d.detalhes}</p>}
              <div className="combinado-acoes">
                <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => fazer(() => equipeResolverDenuncia(d.id, !d.resolvida), d.resolvida ? "Denúncia reaberta." : "Denúncia marcada como resolvida.")}>
                  {d.resolvida ? "Reabrir" : "Marcar como resolvida"}
                </button>
                {d.alvo_tipo === "perfil" && (
                  <button type="button" className="botao botao-perigo botao-pequeno" onClick={() => { if (window.confirm("Tirar este portfólio da busca? O aluno pode voltar a publicar depois.")) fazer(() => equipeTirarPerfil(d.alvo), "Portfólio tirado da busca."); }}>
                    Tirar portfólio da busca
                  </button>
                )}
                {d.alvo_tipo === "recomendacao" && (
                  <button type="button" className="botao botao-perigo botao-pequeno" onClick={() => { if (window.confirm("Tirar esta recomendação do portfólio? O texto é apagado.")) fazer(() => equipeRemoverRecomendacao(d.alvo), "Recomendação removida."); }}>
                    Remover recomendação
                  </button>
                )}
                {d.alvo_tipo === "oportunidade" && (
                  <button type="button" className="botao botao-perigo botao-pequeno" onClick={() => fazer(() => equipeMudarVaga(d.alvo, "recusada"), "Vaga tirada do mural.")}>
                    Tirar vaga do mural
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      )}

      {dados && abaAtual === "feedbacks" && (
        <section className="equipe-lista" aria-label="Feedbacks">
          {!dados.feedbacks.length && <p className="suave">Nenhum feedback ainda.</p>}
          {dados.feedbacks.map((f) => (
            <article key={f.id} className="cartao equipe-item">
              <div className="combinado-topo">
                <span className="selo-status">{f.tipo}</span>
                <span className="suave">{dia(f.criado_em)}{f.nota ? ` · nota ${f.nota}` : ""}{f.pagina ? ` · ${f.pagina}` : ""}</span>
              </div>
              <p className="equipe-texto">{f.mensagem}</p>
              {excluindo === f.id ? (
                <div className="equipe-confirmar" role="group" aria-label="Confirmar exclusão">
                  <p>Excluir este feedback? Ele some do painel e do banco, e não dá para desfazer.</p>
                  <div className="combinado-acoes">
                    <button
                      type="button"
                      className="botao botao-perigo botao-pequeno"
                      onClick={() => { setExcluindo(null); fazer(() => equipeExcluirFeedback(f.id), "Feedback excluído."); }}
                    >
                      Sim, excluir
                    </button>
                    <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => setExcluindo(null)} autoFocus>
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="combinado-acoes">
                  <button type="button" className="botao botao-contorno botao-perigo botao-pequeno" onClick={() => setExcluindo(f.id)}>
                    Excluir
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {dados && abaAtual === "planos" && (
        <ListaPlanos
          contas={dados.contas}
          onMudar={(c, plano, ate) => fazer(() => equipeMudarPlano(c.id, plano, ate), plano === "premium" ? "Premium liberado." : "Voltou para o plano grátis.")}
        />
      )}
    </div>
  );
}

type FiltroPlano = "todos" | "pedidos" | "premium";

/** Lista de contas em cartões: cabe no celular sem rolar para o lado. */
function ListaPlanos({ contas, onMudar }: { contas: ContaEquipe[]; onMudar: (c: ContaEquipe, plano: "gratis" | "premium", ate: string | null) => void }) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroPlano>("todos");
  const { usuario } = useSessao();
  const pediu = (c: ContaEquipe) => !!c.plano_pedido && c.plano === "gratis";
  const n = { todos: contas.length, pedidos: contas.filter(pediu).length, premium: contas.filter((c) => c.plano === "premium").length };
  const termo = busca.trim().toLowerCase();
  const lista = contas.filter(
    (c) =>
      (filtro === "todos" || (filtro === "pedidos" ? pediu(c) : c.plano === "premium")) &&
      (!termo || [c.nome, c.empresa, c.email].some((x) => x?.toLowerCase().includes(termo))),
  );
  const FILTROS: { id: FiltroPlano; rotulo: string }[] = [
    { id: "todos", rotulo: "Todas" },
    { id: "pedidos", rotulo: "Na lista do Premium" },
    { id: "premium", rotulo: "Já são Premium" },
  ];

  return (
    <section className="equipe-lista" aria-label="Planos">
      <p className="suave" style={{ margin: 0 }}>Quem entrou na lista do Premium aparece primeiro. Sem data, o Premium não tem prazo para acabar.</p>
      <div className="equipe-planos-filtros">
        <label className="campo">
          Buscar conta
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome ou e-mail" />
        </label>
        <div className="equipe-filtro-chips" role="group" aria-label="Mostrar">
          {FILTROS.map((f) => (
            <button key={f.id} type="button" className={filtro === f.id ? "chip-filtro ativo" : "chip-filtro"} aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
              {f.rotulo} <span className="chip-contagem">{n[f.id]}</span>
            </button>
          ))}
        </div>
      </div>
      {lista.length === 0 && <p className="suave">Nenhuma conta encontrada.</p>}
      {lista.map((c) => <CartaoPlano key={c.id} c={c} pediu={pediu(c)} propria={c.id === usuario?.id} onMudar={(plano, ate) => onMudar(c, plano, ate)} />)}
    </section>
  );
}

function CartaoPlano({ c, pediu, propria, onMudar }: { c: ContaEquipe; pediu: boolean; propria: boolean; onMudar: (plano: "gratis" | "premium", ate: string | null) => void }) {
  const [ate, setAte] = useState(c.plano_ate ?? "");
  const usuario = (c.email ?? "").split("@")[0];
  const nome = c.empresa || c.nome || usuario || "Conta sem nome";
  const premium = c.plano === "premium";
  // Confirmação dentro do cartão: um toque sem querer não muda o plano de ninguém.
  const [confirmar, setConfirmar] = useState(false);
  const novo = premium ? "gratis" : "premium";
  return (
    <article className={pediu ? "cartao equipe-conta pediu" : "cartao equipe-conta"}>
      <div className="equipe-conta-topo">
        <div className="equipe-conta-nome">
          <h2>{nome}</h2>
          <span className="ajuda">{c.email}</span>
        </div>
        {pediu && <span className="selo-status selo-proposto">Na lista do Premium</span>}
      </div>
      <div className="equipe-conta-selos">
        <span className="etiqueta">{c.tipo === "contratante" ? "Contratante" : "Aluno"}</span>
        <span className={premium ? "etiqueta etiqueta-premium" : "etiqueta"}>
          {premium ? `Premium${c.plano_ate ? ` até ${formatarData(c.plano_ate)}` : " sem prazo"}` : "Grátis"}
        </span>
        {c.criada_em && <span className="suave equipe-conta-desde">desde {dia(c.criada_em)}</span>}
      </div>
      {propria ? (
        <p className="ajuda" style={{ margin: 0 }}>
          Esta é a sua conta. Por segurança, ninguém da equipe muda o próprio plano: peça para outra pessoa da equipe.
        </p>
      ) : confirmar ? (
        <div className="equipe-confirmar" role="alertdialog" aria-label="Confirmar mudança de plano">
          <p>
            {novo === "premium"
              ? `Liberar o Premium para ${nome}${ate ? ` até ${formatarData(ate)}` : " sem prazo"}? Nenhum pagamento é cobrado.`
              : `Voltar ${nome} para o plano grátis? Os recursos Premium somem na hora.`}
          </p>
          <div className="equipe-confirmar-botoes">
            <button type="button" className="botao botao-primario" onClick={() => { setConfirmar(false); onMudar(novo, novo === "premium" ? ate || null : null); }}>
              {novo === "premium" ? "Sim, liberar" : "Sim, voltar ao grátis"}
            </button>
            <button type="button" className="botao botao-contorno" onClick={() => setConfirmar(false)}>Cancelar</button>
          </div>
        </div>
      ) : premium ? (
        <button type="button" className="botao botao-contorno equipe-conta-botao" onClick={() => setConfirmar(true)}>Voltar ao grátis</button>
      ) : (
        <div className="equipe-conta-acao">
          <label className="campo">
            Premium até (opcional)
            <input type="date" value={ate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setAte(e.target.value)} />
          </label>
          <button type="button" className="botao botao-primario equipe-conta-botao" onClick={() => setConfirmar(true)}>Liberar Premium</button>
        </div>
      )}
    </article>
  );
}
