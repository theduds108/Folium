"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatarData } from "@/lib/formato";
import {
  conferirNovidade,
  equipeExcluirNovidade,
  equipeNovidades,
  equipeSalvarNovidade,
  LIMITES_NOVIDADE,
  NOME_PUBLICO,
  NOVIDADES,
  PAGINAS_LINK,
  SQL_NOVIDADES,
  type NovidadeEquipe,
  type Publico,
  type RascunhoNovidade,
} from "@/lib/novidades";

function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const VAZIO = (): RascunhoNovidade => ({ data: hoje(), titulo: "", texto: "", para: "todos", link_href: "", link_rotulo: "", publicada: true });

const deNovidade = (n: NovidadeEquipe): RascunhoNovidade => ({
  id: n.id, data: String(n.data).slice(0, 10), titulo: n.titulo, texto: n.texto, para: n.para,
  link_href: n.link_href ?? "", link_rotulo: n.link_rotulo ?? "", publicada: n.publicada,
});

/**
 * Aba "Novidades" do painel da equipe: escrever o que mudou no Fólium sem mexer em código.
 * Publicada aparece em /novidades e acende o selo "Novo" no menu de quem ainda não viu.
 */
export function NovidadesEquipe() {
  const [lista, setLista] = useState<NovidadeEquipe[] | null | undefined>(undefined);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [form, setForm] = useState<RascunhoNovidade | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  /** A equipe escolheu "Outra página do Fólium…" e digita o endereço. */
  const [outraPagina, setOutraPagina] = useState(false);
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    let ativo = true;
    equipeNovidades()
      .then((d) => { if (ativo) { setLista(d); setErro(""); } })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [versao]);

  const mudar = (p: Partial<RascunhoNovidade>) => setForm((f) => (f ? { ...f, ...p } : f));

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
    const problema = conferirNovidade(form);
    if (problema) return setAviso(problema);
    setSalvando(true);
    setAviso("");
    try {
      await equipeSalvarNovidade(form);
      const futura = form.data > hoje();
      setAviso(!form.publicada ? "Rascunho salvo. Ninguém vê até você publicar." : futura ? `Salva. Aparece para o público em ${formatarData(form.data)}.` : "Publicada: já aparece em Novidades, com o selo Novo para quem ainda não viu.");
      setForm(null);
      recarregar();
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  if (erro) return <p className="erro" role="alert">{erro}</p>;
  if (lista === undefined) return <p className="suave">Carregando…</p>;
  if (lista === null) return <p className="erro" role="alert">{SQL_NOVIDADES}</p>;

  const publicadas = lista.filter((n) => n.publicada).length;
  const paginaConhecida = !outraPagina;
  const abrir = (r: RascunhoNovidade) => {
    setForm(r);
    setOutraPagina(!!r.link_href && !PAGINAS_LINK.some((p) => p.href === r.link_href));
    setAviso("");
  };

  return (
    <section className="equipe-lista novidades-equipe" aria-label="Novidades do app">
      <p className="suave" style={{ margin: 0 }}>
        Conte aos usuários o que mudou no Fólium, em linguagem simples e sem termos técnicos. Quando publicada, a novidade
        aparece em <Link href="/novidades/" className="link-texto">Novidades</Link> e acende o selo Novo no menu de quem
        ainda não viu. Mudanças que são só do painel da equipe não entram aqui.
      </p>
      <p className="visualmente-oculto" role="status" aria-live="polite">{aviso}</p>
      {aviso && <p className="aviso" role="status">{aviso}</p>}

      <dl className="metricas-totais">
        <div><dt>Escritas pela equipe</dt><dd>{lista.length}</dd></div>
        <div><dt>Publicadas</dt><dd>{publicadas}</dd></div>
        <div><dt>Já no site pelo código</dt><dd>{NOVIDADES.length}</dd></div>
      </dl>

      {form ? (
        <form className="cartao bloco novidade-form" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
          <h2 className="h-pequeno">{form.id ? "Editar novidade" : "Nova novidade"}</h2>
          <div className="novidade-form-linha">
            <label className="campo">
              <span>Data</span>
              <input type="date" value={form.data} onChange={(e) => mudar({ data: e.target.value })} required />
            </label>
            <label className="campo">
              <span>Para quem</span>
              <select value={form.para} onChange={(e) => mudar({ para: e.target.value as Publico })}>
                {(Object.keys(NOME_PUBLICO) as Publico[]).map((p) => (
                  <option key={p} value={p}>{p === "todos" ? "Todos (inclui visitantes)" : NOME_PUBLICO[p].replace("Para ", "Só ")}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="campo">
            <span>Título ({form.titulo.length}/{LIMITES_NOVIDADE.titulo})</span>
            <input value={form.titulo} maxLength={LIMITES_NOVIDADE.titulo} placeholder="Candidatura com um clique" onChange={(e) => mudar({ titulo: e.target.value })} required />
          </label>
          <label className="campo">
            <span>Texto ({form.texto.length}/{LIMITES_NOVIDADE.texto}). Diga o que a pessoa ganha, em uma ou duas frases.</span>
            <textarea rows={4} value={form.texto} maxLength={LIMITES_NOVIDADE.texto} onChange={(e) => mudar({ texto: e.target.value })} required />
          </label>
          <div className="novidade-form-linha">
            <label className="campo">
              <span>Link para (opcional)</span>
              <select value={paginaConhecida ? form.link_href : "outra"} onChange={(e) => {
                const v = e.target.value;
                setOutraPagina(v === "outra");
                if (v === "outra") return mudar({ link_href: "/" });
                const pagina = PAGINAS_LINK.find((p) => p.href === v);
                mudar({ link_href: v, link_rotulo: v && !form.link_rotulo && pagina ? `Ver ${pagina.nome.toLowerCase()}` : form.link_rotulo });
              }}>
                <option value="">Sem link</option>
                {PAGINAS_LINK.map((p) => <option key={p.href} value={p.href}>{p.nome}</option>)}
                <option value="outra">Outra página do Fólium…</option>
              </select>
            </label>
            {form.link_href !== "" && (
              <label className="campo">
                <span>Texto do link</span>
                <input value={form.link_rotulo} maxLength={LIMITES_NOVIDADE.rotulo} placeholder="Ver talentos" onChange={(e) => mudar({ link_rotulo: e.target.value })} />
              </label>
            )}
          </div>
          {!paginaConhecida && (
            <label className="campo">
              <span>Endereço da página (sempre do Fólium, começando com /)</span>
              <input value={form.link_href} maxLength={LIMITES_NOVIDADE.href} placeholder="/jornal/" onChange={(e) => mudar({ link_href: e.target.value })} />
            </label>
          )}
          <label className="opcao">
            <input type="checkbox" checked={form.publicada} onChange={(e) => mudar({ publicada: e.target.checked })} />
            <span>Publicar (desmarcado, fica como rascunho que só a equipe vê)</span>
          </label>

          <div className="novidade-previa" aria-label="Prévia">
            <span className="rotulo-previa suave">Prévia</span>
            <div className="nv-item cartao nv-novo">
              <div className="nv-meta">
                <span className="nv-selo">Novo</span>
                {form.para !== "todos" && <span className="nv-publico">{NOME_PUBLICO[form.para]}</span>}
              </div>
              <h3>{form.titulo || "Título da novidade"}</h3>
              <p>{form.texto || "O texto aparece aqui."}</p>
              {form.link_href && form.link_rotulo && <span className="link-texto">{form.link_rotulo}</span>}
            </div>
          </div>

          <div className="acoes-linha">
            <button type="submit" className="botao botao-primario" disabled={salvando}>{salvando ? "Salvando…" : form.publicada ? "Salvar e publicar" : "Salvar rascunho"}</button>
            <button type="button" className="botao botao-contorno" disabled={salvando} onClick={() => { setForm(null); setAviso(""); }}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="acoes-linha">
          <button type="button" className="botao botao-primario" onClick={() => abrir(VAZIO())}>Escrever novidade</button>
        </div>
      )}

      {!lista.length && <p className="suave">Nenhuma novidade escrita pela equipe ainda. As que vêm no código continuam aparecendo normalmente.</p>}
      {lista.map((n) => {
        const futura = String(n.data).slice(0, 10) > hoje();
        return (
          <article key={n.id} className="cartao equipe-item">
            <div className="combinado-topo">
              <span className={`selo-status ${n.publicada && !futura ? "selo-aceito" : "selo-proposto"}`}>{!n.publicada ? "rascunho" : futura ? "agendada" : "publicada"}</span>
              <span className="suave">{formatarData(String(n.data).slice(0, 10))} · {NOME_PUBLICO[n.para]}</span>
            </div>
            <h2>{n.titulo}</h2>
            <p className="equipe-texto">{n.texto}</p>
            {n.link_href && <p className="ajuda">Link: {n.link_rotulo} ({n.link_href})</p>}
            {excluindo === n.id ? (
              <div className="equipe-confirmar" role="group" aria-label="Confirmar exclusão">
                <p>Excluir “{n.titulo}”? Ela sai do site e não dá para desfazer.</p>
                <div className="combinado-acoes">
                  <button type="button" className="botao botao-perigo botao-pequeno" onClick={() => { setExcluindo(null); fazer(() => equipeExcluirNovidade(n.id), "Novidade excluída."); }}>Sim, excluir</button>
                  <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => setExcluindo(null)} autoFocus>Cancelar</button>
                </div>
              </div>
            ) : (
              <div className="combinado-acoes">
                <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => { abrir(deNovidade(n)); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
                {n.publicada ? (
                  <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => fazer(() => equipeSalvarNovidade({ ...deNovidade(n), publicada: false }), "Saiu do site e voltou a ser rascunho.")}>Tirar do site</button>
                ) : (
                  <button type="button" className="botao botao-primario botao-pequeno" onClick={() => fazer(() => equipeSalvarNovidade({ ...deNovidade(n), publicada: true }), "Publicada.")}>Publicar</button>
                )}
                <button type="button" className="botao botao-contorno botao-perigo botao-pequeno" onClick={() => setExcluindo(n.id)}>Excluir</button>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
