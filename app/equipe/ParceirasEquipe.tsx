"use client";

import { useCallback, useEffect, useState } from "react";
import { ImgSegura } from "@/lib/arquivos";
import { formatarData } from "@/lib/formato";
import {
  enviarLogo,
  equipeExcluirParceira,
  equipeParceiras,
  equipeReordenarParceiras,
  equipeSalvarParceira,
  LIMITES_PARCEIRA,
  SQL_PARCEIRAS,
  type ParceiraEquipe,
  type RascunhoParceira,
} from "@/lib/parceiras";
import { useSessao } from "@/lib/sessao";

const VAZIO: RascunhoParceira = { nome: "", logo_url: "", depoimento: "", depoimento_autor: "", autorizado: false, autorizacao_registro: "" };

const deParceira = (p: ParceiraEquipe): RascunhoParceira => ({
  id: p.id, nome: p.nome, logo_url: p.logo_url ?? "", depoimento: p.depoimento, depoimento_autor: p.depoimento_autor,
  autorizado: p.autorizado, autorizacao_registro: p.autorizacao_registro, ordem: p.ordem,
});

/**
 * Aba "Empresas parceiras" do painel da equipe: cadastrar nome, logo e depoimento, marcar se a empresa
 * autorizou aparecer no site e escolher a ordem. Só as autorizadas aparecem na página inicial e em /parcerias.
 */
export function ParceirasEquipe() {
  const { usuario } = useSessao();
  const [lista, setLista] = useState<ParceiraEquipe[] | null | undefined>(undefined);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [form, setForm] = useState<RascunhoParceira | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let ativo = true;
    equipeParceiras()
      .then((d) => { if (ativo) { setLista(d); setErro(""); } })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [versao]);

  const mudar = (p: Partial<RascunhoParceira>) => setForm((f) => (f ? { ...f, ...p } : f));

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

  const salvar = async () => {
    if (!form) return;
    setAviso("");
    if (form.nome.trim().length < 2) return setAviso("Escreva o nome da empresa.");
    if (form.autorizado && !form.autorizacao_registro.trim())
      return setAviso("Anote como a empresa autorizou (ex.: e-mail de quem, em que data) antes de mostrar no site.");
    setSalvando(true);
    try {
      // Empresa nova entra no fim da lista.
      const ordem = form.id ? form.ordem : ((lista ?? []).reduce((m, p) => Math.max(m, p.ordem), 0) + 10);
      await equipeSalvarParceira({ ...form, ordem });
      setAviso(form.autorizado ? "Empresa salva e visível no site." : "Empresa salva. Ela só aparece no site depois de marcada como autorizada.");
      setForm(null);
      recarregar();
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  const subirLogo = async (arquivo: File | undefined) => {
    if (!arquivo || !usuario) return;
    setEnviando(true);
    setAviso("");
    try {
      mudar({ logo_url: await enviarLogo(usuario.id, arquivo) });
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const mover = (i: number, passo: -1 | 1) => {
    if (!lista) return;
    const nova = [...lista];
    const [item] = nova.splice(i, 1);
    nova.splice(i + passo, 0, item!);
    setLista(nova);
    fazer(() => equipeReordenarParceiras(nova), "Ordem salva.");
  };

  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (lista === undefined) return <p className="suave">Carregando…</p>;
  if (lista === null) return <p className="erro" role="alert">{SQL_PARCEIRAS}</p>;

  const visiveis = lista.filter((p) => p.autorizado).length;

  return (
    <section className="equipe-lista parceiras-equipe" aria-label="Empresas parceiras">
      <p className="suave" style={{ margin: 0 }}>
        Empresas que aparecem na página inicial e em Parcerias, com logo e depoimento. Só aparece quem estiver marcado
        como <strong>autorizado</strong>, e sem nenhuma autorizada a seção some do site. Cadastre só empresas reais que
        deram autorização por escrito.
      </p>
      <p className="visualmente-oculto" role="status" aria-live="polite">{aviso}</p>
      {aviso && <p className="aviso" role="status">{aviso}</p>}

      <dl className="metricas-totais">
        <div><dt>Cadastradas</dt><dd>{lista.length}</dd></div>
        <div><dt>No site</dt><dd>{visiveis}</dd><span className="suave">autorizadas</span></div>
      </dl>

      {form ? (
        <form className="cartao bloco parceira-form" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
          <h2 className="h-pequeno">{form.id ? "Editar empresa" : "Nova empresa parceira"}</h2>
          <label className="campo">
            <span>Nome da empresa</span>
            <input value={form.nome} maxLength={LIMITES_PARCEIRA.nome} onChange={(e) => mudar({ nome: e.target.value })} required />
          </label>
          <div className="campo">
            <span>Logo (PNG com fundo transparente fica melhor; sem logo, aparece o nome)</span>
            {form.logo_url && (
              <span className="parceira-logo parceira-logo-previa">
                <ImgSegura src={form.logo_url} alt={`Logo de ${form.nome || "empresa"}`} width={160} height={80} />
              </span>
            )}
            <div className="acoes-linha">
              <label className="botao botao-contorno" style={{ cursor: "pointer" }}>
                {enviando ? "Enviando…" : form.logo_url ? "Trocar logo" : "Escolher logo"}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="visualmente-oculto" disabled={enviando} onChange={(e) => { subirLogo(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {form.logo_url && <button type="button" className="botao botao-contorno" onClick={() => mudar({ logo_url: "" })}>Tirar logo</button>}
            </div>
          </div>
          <label className="campo">
            <span>Depoimento, opcional ({form.depoimento.length}/{LIMITES_PARCEIRA.depoimento}). Use as palavras da empresa, sem editar.</span>
            <textarea rows={4} value={form.depoimento} maxLength={LIMITES_PARCEIRA.depoimento} onChange={(e) => mudar({ depoimento: e.target.value })} />
          </label>
          <label className="campo">
            <span>Quem assina o depoimento (nome e cargo, opcional)</span>
            <input value={form.depoimento_autor} maxLength={LIMITES_PARCEIRA.autor} placeholder="Ana Souza, sócia" onChange={(e) => mudar({ depoimento_autor: e.target.value })} />
          </label>
          <fieldset className="campo parceira-autorizacao">
            <legend>Autorização</legend>
            <label className="opcao">
              <input type="checkbox" checked={form.autorizado} onChange={(e) => mudar({ autorizado: e.target.checked })} />
              <span>A empresa autorizou mostrar o nome, o logo e o depoimento no site</span>
            </label>
            <label className="campo">
              <span>Como autorizou (só a equipe vê){form.autorizado ? "" : ", opcional enquanto não autorizada"}</span>
              <input value={form.autorizacao_registro} maxLength={LIMITES_PARCEIRA.registro} placeholder="E-mail de Ana Souza em 30/11/2026" onChange={(e) => mudar({ autorizacao_registro: e.target.value })} required={form.autorizado} />
            </label>
          </fieldset>
          <div className="acoes-linha">
            <button type="submit" className="botao botao-primario" disabled={salvando || enviando}>{salvando ? "Salvando…" : "Salvar"}</button>
            <button type="button" className="botao botao-contorno" disabled={salvando} onClick={() => { setForm(null); setAviso(""); }}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="acoes-linha">
          <button type="button" className="botao botao-primario" onClick={() => { setForm({ ...VAZIO }); setAviso(""); }}>Cadastrar empresa</button>
        </div>
      )}

      {!lista.length && <p className="suave">Nenhuma empresa cadastrada. Enquanto não houver uma autorizada, a seção não aparece no site.</p>}
      {lista.map((p, i) => (
        <article key={p.id} className="cartao equipe-item parceira-item">
          <div className="combinado-topo">
            <span className="selo-status">{p.autorizado ? "no site" : "não autorizada"}</span>
            <span className="suave">
              {p.autorizado && p.autorizado_em ? `autorizada em ${formatarData(p.autorizado_em.slice(0, 10))}` : "fora do site"}
              {p.autorizacao_registro ? ` · ${p.autorizacao_registro}` : ""}
            </span>
          </div>
          <div className="parceira-item-corpo">
            <span className="parceira-logo">
              {p.logo_url ? <ImgSegura src={p.logo_url} alt={`Logo de ${p.nome}`} width={160} height={80} loading="lazy" /> : <span className="parceira-nome">{p.nome}</span>}
            </span>
            <div>
              <h2>{p.nome}</h2>
              {p.depoimento ? (
                <blockquote className="pesquisa-citacao">“{p.depoimento}”{p.depoimento_autor ? <footer className="suave">{p.depoimento_autor}</footer> : null}</blockquote>
              ) : (
                <p className="suave" style={{ margin: 0 }}>Sem depoimento: aparece só o logo.</p>
              )}
            </div>
          </div>
          {excluindo === p.id ? (
            <div className="equipe-confirmar" role="group" aria-label="Confirmar exclusão">
              <p>Excluir {p.nome}? Ela sai do painel e do site, e não dá para desfazer.</p>
              <div className="combinado-acoes">
                <button type="button" className="botao botao-perigo botao-pequeno" onClick={() => { setExcluindo(null); fazer(() => equipeExcluirParceira(p.id), "Empresa excluída."); }}>Sim, excluir</button>
                <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => setExcluindo(null)} autoFocus>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="combinado-acoes">
              <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => { setForm(deParceira(p)); setAviso(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
              {p.autorizado ? (
                <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => fazer(() => equipeSalvarParceira({ ...deParceira(p), autorizado: false }), `${p.nome} saiu do site.`)}>Tirar do site</button>
              ) : null}
              <button type="button" className="botao botao-contorno botao-pequeno" disabled={i === 0} aria-label={`Subir ${p.nome} na ordem`} onClick={() => mover(i, -1)}>↑ Subir</button>
              <button type="button" className="botao botao-contorno botao-pequeno" disabled={i === lista.length - 1} aria-label={`Descer ${p.nome} na ordem`} onClick={() => mover(i, 1)}>↓ Descer</button>
              <button type="button" className="botao botao-contorno botao-perigo botao-pequeno" onClick={() => setExcluindo(p.id)}>Excluir</button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
