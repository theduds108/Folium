"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ALUNOS_VITRINE, CURSOS, type Aluno } from "@/lib/data";
import { GRUPOS_SERVICOS_FILTRO } from "@/components/OpcoesServicos";
import { Seletor } from "@/components/Seletor";
import { CartaoFavoritavel } from "@/components/SalvarTalento";
import { EsqueletoPolaroide } from "@/components/Esqueleto";
import { listarAlunosReais } from "@/lib/repositorio";
import { bancoLigado } from "@/lib/supabase";
import { useConta } from "@/lib/conta";
import { portfolioCompleto } from "@/lib/completude";
import { TravaPremium } from "@/components/Area";
import { vitrinePublica } from "@/lib/negocios";
import { PedirConta } from "@/components/SoComConta";

function normalizar(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function BuscaTalentos() {
  const params = useSearchParams();
  const idExtra = useId();
  const [texto, setTexto] = useState(params.get("q") ?? "");
  const [curso, setCurso] = useState("");
  const [servico, setServico] = useState(params.get("servico") ?? "");
  const [soDisponiveis, setSoDisponiveis] = useState(false);
  const [reais, setReais] = useState<Aluno[]>([]);
  const [carregando, setCarregando] = useState(bancoLigado);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const { conta, premium, logado, carregando: contaCarregando } = useConta();
  // Filtros avançados: só para contratante Premium (filtram o que já aparece na lista; nenhum dado novo é mostrado).
  const [soCompletos, setSoCompletos] = useState(false);
  const [soComRecomendacao, setSoComRecomendacao] = useState(false);
  const [soMaisTrabalhos, setSoMaisTrabalhos] = useState(false);
  const [soEstagio, setSoEstagio] = useState(false);
  const ehContratante = conta?.tipo === "contratante";
  const avancados = ehContratante && premium;
  // Sem conta: só a vitrine aberta (portfólios sem contatos). Fechada no banco, volta o convite para entrar.
  const [fechada, setFechada] = useState(false);

  // Só carrega quando já se sabe se há conta; quem já entrou não recarrega quando a conta é conferida de novo.
  const pronto = logado || !contaCarregando;

  useEffect(() => {
    if (!pronto) return;
    let ativo = true;
    setFalhou(false);
    setFechada(false);
    if (tentativa) setCarregando(true);
    (logado ? listarAlunosReais(true) : vitrinePublica())
      .then((r) => {
        if (!ativo) return;
        if (r === null) setFechada(true);
        else setReais(r);
      })
      .catch(() => ativo && setFalhou(true))
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, [tentativa, logado, pronto]);

  const todos = useMemo(() => [...reais, ...ALUNOS_VITRINE], [reais]);

  const cursos = useMemo(() => [...new Set([...CURSOS, ...todos.map((a) => a.curso)])].sort((a, b) => a.localeCompare(b, "pt-BR")), [todos]);

  const resultado = useMemo(() => {
    const termos = normalizar(texto).split(/\s+/).filter(Boolean);
    return todos.filter((a) => {
      if (curso && a.curso !== curso) return false;
      if (servico && !a.servicos.includes(servico)) return false;
      if (soDisponiveis && !a.disponivel) return false;
      if (avancados) {
        if (soCompletos && !portfolioCompleto(a)) return false;
        if (soComRecomendacao && !(a.recomendacoes?.length)) return false;
        if (soMaisTrabalhos && a.trabalhos.length < 3) return false;
        if (soEstagio && !a.tiposVaga?.includes("Estágio")) return false;
      }
      if (termos.length === 0) return true;
      const alvo = normalizar(
        [a.nome, a.titulo ?? "", a.curso, a.bio, ...a.servicos, ...a.habilidades, ...a.trabalhos.map((t) => t.titulo)].join(" ")
      );
      return termos.every((t) => alvo.includes(t));
    });
  }, [todos, texto, curso, servico, soDisponiveis, avancados, soCompletos, soComRecomendacao, soMaisTrabalhos, soEstagio]);

  const ativos = [
    curso,
    servico,
    soDisponiveis ? "Só disponíveis" : "",
    avancados && soCompletos ? "Portfólio completo" : "",
    avancados && soComRecomendacao ? "Com recomendação" : "",
    avancados && soMaisTrabalhos ? "3+ trabalhos" : "",
    avancados && soEstagio ? "Aceita estágio" : "",
  ].filter(Boolean);
  const temFiltro = ativos.length > 0 || texto.trim() !== "";

  const limpar = () => {
    setTexto("");
    setCurso("");
    setServico("");
    setSoDisponiveis(false);
    setSoCompletos(false);
    setSoComRecomendacao(false);
    setSoMaisTrabalhos(false);
    setSoEstagio(false);
  };

  const total = resultado.length;

  if (fechada)
    return <PedirConta titulo="Entre para ver os talentos" texto="A busca de talentos é só para quem tem conta no Fólium. A conta é grátis: aluno usa o e-mail institucional, empresa ou contratante usa qualquer e-mail." />;

  return (
    <div className="arquivo">
      <section className="mesa" aria-labelledby={`${idExtra}-titulo`}>
        <div className="mesa-topo">
          <h2 className="mesa-titulo" id={`${idExtra}-titulo`}>Mesa de pesquisa</h2>
          {temFiltro && (
            <button type="button" className="mesa-limpar" onClick={limpar}>
              Limpar
            </button>
          )}
        </div>
        <form className="mesa-form" role="search" onSubmit={(e) => e.preventDefault()}>
          <label className="campo">
            Buscar
            <input
              type="search"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Nome, habilidade, tipo de trabalho…"
            />
          </label>
          <button
            type="button"
            className="mesa-alternar"
            aria-expanded={filtrosAbertos}
            aria-controls={`${idExtra}-extra`}
            onClick={() => setFiltrosAbertos((x) => !x)}
          >
            <span>Filtros{ativos.length > 0 ? ` (${ativos.length})` : ""}</span>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div className="mesa-extra" id={`${idExtra}-extra`} data-aberta={filtrosAbertos}>
            <div className="mesa-extra-interno">
              <div className="campo">
                Curso
                <Seletor
                  aria-label="Curso"
                  valor={curso}
                  onMudar={setCurso}
                  placeholder="Todos"
                  grupos={[{ opcoes: [{ valor: "", rotulo: "Todos" }, ...cursos] }]}
                />
              </div>
              <div className="campo">
                Serviço
                <Seletor aria-label="Serviço" valor={servico} onMudar={setServico} placeholder="Todos" grupos={GRUPOS_SERVICOS_FILTRO} />
              </div>
              <label className="filtro-check">
                <input type="checkbox" checked={soDisponiveis} onChange={(e) => setSoDisponiveis(e.target.checked)} />
                Só quem está disponível
              </label>
              {avancados && (
                <>
                  <label className="filtro-check">
                    <input type="checkbox" checked={soCompletos} onChange={(e) => setSoCompletos(e.target.checked)} />
                    Portfólio completo
                  </label>
                  <label className="filtro-check">
                    <input type="checkbox" checked={soComRecomendacao} onChange={(e) => setSoComRecomendacao(e.target.checked)} />
                    Com recomendação de professor ou colega
                  </label>
                  <label className="filtro-check">
                    <input type="checkbox" checked={soMaisTrabalhos} onChange={(e) => setSoMaisTrabalhos(e.target.checked)} />
                    Com 3 trabalhos ou mais
                  </label>
                  <label className="filtro-check">
                    <input type="checkbox" checked={soEstagio} onChange={(e) => setSoEstagio(e.target.checked)} />
                    Aceita estágio
                  </label>
                </>
              )}
              {ehContratante && !premium && (
                <TravaPremium compacto titulo="Filtros avançados" texto="No Premium você filtra por portfólio completo, com recomendação, com 3 trabalhos ou mais e por quem aceita estágio." />
              )}
            </div>
          </div>
        </form>
      </section>

      <div className="arquivo-resultados">
        <p className="contagem" aria-live="polite">
          <strong>{total}</strong> {total === 1 ? "talento" : "talentos"}
          {ativos.length > 0 && <span className="contagem-filtros"> · {ativos.join(" · ")}</span>}
          {carregando && <span className="contagem-filtros"> · carregando perfis…</span>}
        </p>

        {falhou && !carregando && reais.length === 0 ? (
          <div className="cartao vazio" role="alert">
            <h3>Não deu para carregar os talentos</h3>
            <p className="suave">Deve ter sido a internet. Confira a conexão e tente de novo.</p>
            <button className="botao botao-contorno" onClick={() => setTentativa((t) => t + 1)}>Tentar de novo</button>
          </div>
        ) : total > 0 || carregando ? (
          <div className="grade-alunos">
            {carregando && [0, 1, 2].map((i) => <EsqueletoPolaroide key={`esq-${i}`} />)}
            {resultado.map((a) => (
              <CartaoFavoritavel key={(a.real ? "r-" : "e-") + a.slug} aluno={a} />
            ))}
          </div>
        ) : (
          <div className="cartao vazio">
            <h3>Nenhum talento com esses filtros</h3>
            <p className="suave">Tente outra palavra ou tire algum filtro.</p>
            <button className="botao botao-contorno" onClick={limpar}>Limpar filtros</button>
          </div>
        )}
      </div>
    </div>
  );
}
