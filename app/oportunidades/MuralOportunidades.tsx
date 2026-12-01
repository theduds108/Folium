"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { OPORTUNIDADES, type Oportunidade } from "@/lib/conteudo";
import { GRUPOS_SERVICOS_FILTRO } from "@/components/OpcoesServicos";
import { Seletor } from "@/components/Seletor";
import { EsqueletoVaga } from "@/components/Esqueleto";
import { MOSTRAR_EXEMPLOS } from "@/lib/config";
import { bancoLigado } from "@/lib/supabase";
import { contatoDaVaga, desmarcarInteresse, listarOportunidadesReais, marcarInteresse, meusInteresses } from "@/lib/repositorio";
import { useSessao } from "@/lib/sessao";
import { useConta } from "@/lib/conta";
import { DenunciarVaga } from "@/components/seguranca/DenunciarAntes";
import { meuPerfilParaVagas } from "@/lib/repositorio";
import { compatibilidade, ordenarPorCompatibilidade, perfilTemDados, type PerfilParaVagas } from "@/lib/compatibilidade";
import { MotivosCompatibilidade, SeloCompatibilidade } from "@/components/VagasParaVoce";

const TIPOS = ["Freela", "Projeto", "Estágio"] as const;

/** Classe do carimbo de cada tipo: forma e cor diferentes, sempre com o nome escrito. */
const CARIMBO: Record<Oportunidade["tipo"], string> = {
  Freela: "carimbo carimbo-freela",
  Projeto: "carimbo carimbo-projeto",
  Estágio: "carimbo carimbo-estagio",
};

function IconeCheck() {
  return (
    <svg className="confirmacao-icone" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="9" fill="currentColor" opacity="0.15" />
      <path d="m5 9.2 2.6 2.6L13 6.4" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MuralOportunidades() {
  const { usuario } = useSessao();
  const { conta } = useConta();
  // "Candidatar-me" é para quem trabalha; contratante só vê as vagas.
  const podeSeInteressar = conta?.tipo !== "contratante";
  const idMesa = useId();
  const [tipo, setTipo] = useState("");
  const [servico, setServico] = useState("");
  const [interesse, setInteresse] = useState<string[]>([]);
  const [reais, setReais] = useState<Oportunidade[]>([]);
  const [carregando, setCarregando] = useState(bancoLigado);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [anuncio, setAnuncio] = useState("");
  const [erroInteresse, setErroInteresse] = useState<{ id: string; texto: string } | null>(null);
  const [perfil, setPerfil] = useState<PerfilParaVagas | null>(null);
  const [ordem, setOrdem] = useState<"recentes" | "compatibilidade">("recentes");

  // Quem vem de "Ver todas por compatibilidade" (painel do aluno) já chega com as vagas ordenadas.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("ordem") === "compatibilidade") setOrdem("compatibilidade");
  }, []);

  // Perfil do próprio aluno (curso, serviços, habilidades, tipos de vaga, cidade) para a compatibilidade.
  // No modo demonstração vem do rascunho guardado neste aparelho.
  const idPerfil = usuario?.id;
  useEffect(() => {
    if (!podeSeInteressar) return setPerfil(null);
    if (!bancoLigado) {
      try {
        const g = JSON.parse(localStorage.getItem("folium-rascunho-perfil") ?? "null") as
          | { curso?: string; servicos?: string[]; habilidades?: string; tiposVaga?: string[]; cidade?: string }
          | null;
        if (g)
          setPerfil({
            curso: g.curso ?? "",
            servicos: g.servicos ?? [],
            habilidades: (g.habilidades ?? "").split(",").map((h) => h.trim()).filter(Boolean),
            tiposVaga: g.tiposVaga ?? [],
            cidade: g.cidade ?? "",
          });
      } catch {
        /* sem rascunho, sem compatibilidade */
      }
      return;
    }
    if (!idPerfil) return;
    let ativo = true;
    meuPerfilParaVagas(idPerfil).then((p) => ativo && setPerfil(p)).catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [idPerfil, podeSeInteressar]);
  const comCompat = perfilTemDados(perfil) ? perfil : null;

  // Interesses já enviados continuam marcados depois de recarregar ou voltar à página.
  const idUsuario = usuario?.id;
  useEffect(() => {
    if (!idUsuario) return;
    let ativo = true;
    meusInteresses(idUsuario).then((ids) => ativo && ids.length && setInteresse((x) => Array.from(new Set([...x, ...ids]))));
    return () => {
      ativo = false;
    };
  }, [idUsuario]);

  useEffect(() => {
    let ativo = true;
    setFalhou(false);
    if (tentativa) setCarregando(true);
    listarOportunidadesReais(true)
      .then((r) => ativo && setReais(r))
      .catch(() => ativo && setFalhou(true))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  // Vagas em destaque (contratante Premium) vêm primeiro.
  const todas = (MOSTRAR_EXEMPLOS || !bancoLigado ? [...reais, ...OPORTUNIDADES] : [...reais]).sort(
    (a, b) => Number(!!b.destaque) - Number(!!a.destaque)
  );
  const porServico = todas.filter((o) => !servico || o.servico === servico);
  const filtrada = porServico.filter((o) => !tipo || o.tipo === tipo);
  const lista = comCompat && ordem === "compatibilidade" ? ordenarPorCompatibilidade(comCompat, filtrada).map((x) => x.vaga) : filtrada;
  const contar = (t: string) => porServico.filter((o) => o.tipo === t).length;

  const tenhoInteresse = async (o: Oportunidade) => {
    setErroInteresse(null);
    setInteresse((x) => (x.includes(o.id) ? x : [...x, o.id]));
    setAnuncio(`Candidatura enviada: ${o.titulo}.${o.contato ? ` Contato da empresa: ${o.contato}.` : ""}`);
    if (!o.real || !usuario) return;
    try {
      await marcarInteresse(o.id, usuario.id);
      // O contato só é liberado pelo banco depois da candidatura.
      const contato = await contatoDaVaga(o.id);
      if (contato) {
        setReais((l) => l.map((v) => (v.id === o.id ? { ...v, contato } : v)));
        setAnuncio(`Candidatura enviada: ${o.titulo}. Contato da empresa: ${contato}.`);
      }
    } catch (e) {
      // Não deu para gravar: desmarca, para o aluno não achar que a empresa recebeu.
      setInteresse((x) => x.filter((i) => i !== o.id));
      setErroInteresse({ id: o.id, texto: (e as Error).message });
      setAnuncio(`Candidatura não enviada: ${(e as Error).message}`);
    }
  };

  const desfazer = async (o: Oportunidade) => {
    setErroInteresse(null);
    setInteresse((x) => x.filter((i) => i !== o.id));
    setAnuncio(`Candidatura retirada: ${o.titulo}.`);
    if (!o.real || !usuario) return;
    try {
      await desmarcarInteresse(o.id, usuario.id);
    } catch (e) {
      setInteresse((x) => (x.includes(o.id) ? x : [...x, o.id]));
      setErroInteresse({ id: o.id, texto: (e as Error).message });
      setAnuncio(`Não deu para retirar a candidatura: ${(e as Error).message}`);
    }
  };

  const limpar = () => {
    setTipo("");
    setServico("");
  };

  return (
    <div className="arquivo">
      <section className="mesa" aria-labelledby={`${idMesa}-titulo`}>
        <div className="mesa-topo">
          <h2 className="mesa-titulo" id={`${idMesa}-titulo`}>Mesa de pesquisa</h2>
          {(tipo || servico) && (
            <button type="button" className="mesa-limpar" onClick={limpar}>
              Limpar
            </button>
          )}
        </div>
        <div className="mesa-form">
          <fieldset className="mesa-tipos">
            <legend>Tipo</legend>
            <div className="opcoes">
              {[{ valor: "", rotulo: "Todos", n: porServico.length }, ...TIPOS.map((t) => ({ valor: t, rotulo: t, n: contar(t) }))].map((op) => (
                <label key={op.rotulo} className="opcao">
                  <input type="radio" name={`${idMesa}-tipo`} value={op.valor} checked={tipo === op.valor} onChange={() => setTipo(op.valor)} />
                  {op.rotulo} <span className="opcao-numero">{op.n}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="campo">
            Serviço
            <Seletor aria-label="Serviço" valor={servico} onMudar={setServico} placeholder="Todos" grupos={GRUPOS_SERVICOS_FILTRO} />
          </div>
          {comCompat && (
            <fieldset className="mesa-tipos">
              <legend>Ordenar</legend>
              <div className="opcoes">
                {([["recentes", "Mais recentes"], ["compatibilidade", "Mais compatíveis"]] as const).map(([valor, rotulo]) => (
                  <label key={valor} className="opcao">
                    <input type="radio" name={`${idMesa}-ordem`} value={valor} checked={ordem === valor} onChange={() => setOrdem(valor)} />
                    {rotulo}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      </section>

      <div className="arquivo-resultados">
        <p className="contagem" aria-live="polite">
          <strong>{lista.length}</strong> {lista.length === 1 ? "oportunidade" : "oportunidades"}
          {(tipo || servico) && <span className="contagem-filtros"> · {[tipo, servico].filter(Boolean).join(" · ")}</span>}
          {comCompat && ordem === "compatibilidade" && <span className="contagem-filtros"> · as que mais combinam com você primeiro</span>}
          {carregando && <span className="contagem-filtros"> · carregando vagas…</span>}
        </p>
        <p className="visualmente-oculto" aria-live="polite">{anuncio}</p>

        {falhou && !carregando && reais.length === 0 ? (
          <div className="cartao vazio" role="alert">
            <h3>Não deu para carregar as vagas</h3>
            <p className="suave">Deve ter sido a internet. Confira a conexão e tente de novo.</p>
            <button className="botao botao-contorno" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</button>
          </div>
        ) : lista.length > 0 || carregando ? (
          <div className="grade-vagas">
            {carregando && [0, 1].map((i) => <EsqueletoVaga key={`esq-${i}`} />)}
            {lista.map((o) => {
              const marcada = interesse.includes(o.id);
              const compat = comCompat ? compatibilidade(comCompat, o) : null;
              return (
                <article key={o.id} className={`cartao vaga vaga-${o.tipo === "Estágio" ? "estagio" : o.tipo.toLowerCase()}`}>
                  <div className="vaga-topo">
                    <span className={CARIMBO[o.tipo]}>{o.tipo}</span>
                    {o.destaque && <span className="carimbo carimbo-destaque">Destaque</span>}
                    <span className="suave vaga-data">{o.publicadaHa}</span>
                  </div>
                  <h3>{o.titulo}</h3>
                  <p className="suave vaga-empresa">{o.empresa} · {o.cidade}</p>
                  <dl className="vaga-dados">
                    <div><dt>Orçamento</dt><dd>{o.orcamento}</dd></div>
                    <div><dt>Prazo</dt><dd>{o.prazo}</dd></div>
                  </dl>
                  {compat && compat.pontos > 0 && (
                    <div className="vaga-compat">
                      <SeloCompatibilidade compat={compat} />
                      <MotivosCompatibilidade compat={compat} />
                    </div>
                  )}
                  <p className="vaga-desc">{o.descricao}</p>
                  {!podeSeInteressar ? null : marcada && o.contato ? (
                    <div className="candidatura-feita">
                      <p className="salvo confirmacao" style={{ margin: 0 }}>
                        <IconeCheck />
                        <span>Candidatura enviada. Fale com a empresa: <strong>{o.contato}</strong></span>
                      </p>
                      <p className="ajuda" style={{ margin: 0 }}>
                        <Link href="/candidaturas" className="link-denuncia">Acompanhar minhas candidaturas</Link> ·{" "}
                        <button type="button" className="link-denuncia" onClick={() => desfazer(o)}>retirar</button>
                      </p>
                    </div>
                  ) : marcada ? (
                    <div className="candidatura-feita">
                      <p className="salvo confirmacao" style={{ margin: 0 }}>
                        <IconeCheck />
                        <span>Candidatura enviada. A empresa recebeu seu portfólio.</span>
                      </p>
                      <p className="ajuda" style={{ margin: 0 }}>
                        <Link href="/candidaturas" className="link-denuncia">Acompanhar minhas candidaturas</Link> ·{" "}
                        <button type="button" className="link-denuncia" onClick={() => desfazer(o)}>retirar</button>
                      </p>
                    </div>
                  ) : (
                    <button type="button" className="botao botao-primario" onClick={() => tenhoInteresse(o)}>
                      Candidatar-me com um clique
                    </button>
                  )}
                  {erroInteresse?.id === o.id && (
                    <p className="erro" role="alert" style={{ margin: 0 }}>{erroInteresse.texto}</p>
                  )}
                  {o.real && <DenunciarVaga vagaId={o.id} empresa={o.empresa} />}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="cartao vazio">
            <h3>Nenhuma oportunidade com esses filtros</h3>
            <p className="suave">Tente outro tipo ou serviço.</p>
            <button className="botao botao-contorno" onClick={limpar}>Limpar filtros</button>
          </div>
        )}
      </div>
    </div>
  );
}
