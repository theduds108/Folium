"use client";

import { useCallback, useEffect, useState } from "react";
import { ImgSegura } from "@/lib/arquivos";
import { Seletor } from "@/components/Seletor";
import { formatarData } from "@/lib/formato";
import { edicaoAtual } from "@/lib/jornal";
import { iniciais, unsplash, type Aluno } from "@/lib/data";
import type { Oportunidade } from "@/lib/conteudo";
import {
  enviarFoto,
  equipeDefinirDestaque,
  equipeExcluirMateria,
  equipeListarMaterias,
  equipeSalvarMateria,
  listarAlunosReais,
  listarDestaques,
  listarOportunidadesReais,
  type Destaques,
  type Materia,
} from "@/lib/repositorio";
import { useSessao } from "@/lib/sessao";

const PUBLICOS: { valor: Materia["publico"]; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos (as duas edições)" },
  { valor: "colaborador", rotulo: "Só colaboradores" },
  { valor: "contratante", rotulo: "Só contratantes" },
];

type Form = {
  id?: string;
  titulo: string; linhaFina: string; editoria: string; publico: Materia["publico"]; texto: string;
  autor: string; autorCurso: string; imagem: string; imagemAlt: string; previa: boolean;
  publicada: boolean; publicadaEm?: string;
};

const VAZIO: Form = {
  titulo: "", linhaFina: "", editoria: "Reportagem", publico: "todos", texto: "",
  autor: "", autorCurso: "", imagem: "", imagemAlt: "", previa: false, publicada: false,
};

const deMateria = (m: Materia): Form => ({
  id: m.id, titulo: m.titulo, linhaFina: m.linhaFina, editoria: m.editoria, publico: m.publico, texto: m.texto,
  autor: m.autor, autorCurso: m.autorCurso ?? "", imagem: m.imagem ?? "", imagemAlt: m.imagemAlt ?? "",
  previa: !!m.previa, publicada: !!m.publicada, publicadaEm: m.publicadaEm,
});

/** Aba "Jornal" do painel da equipe: escrever e publicar matérias e escolher os destaques da semana. */
export function JornalEquipe() {
  const { usuario } = useSessao();
  const edicao = edicaoAtual();
  const [materias, setMaterias] = useState<Materia[] | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [vagas, setVagas] = useState<Oportunidade[]>([]);
  const [destaques, setDestaques] = useState<Destaques>({});
  const [escTalento, setEscTalento] = useState("");
  const [escVaga, setEscVaga] = useState("");

  const carregar = useCallback(() => {
    equipeListarMaterias().then((l) => { setMaterias(l); setErro(""); }).catch((e: Error) => setErro(e.message));
    listarDestaques(edicao.semana).then((d) => { setDestaques(d); setEscTalento(d.talento ?? ""); setEscVaga(d.vaga ?? ""); });
  }, [edicao.semana]);

  useEffect(() => {
    carregar();
    listarAlunosReais().then(setAlunos);
    listarOportunidadesReais().then(setVagas);
  }, [carregar]);

  const mudar = (p: Partial<Form>) => setForm((f) => (f ? { ...f, ...p } : f));

  const salvar = async (publicar: boolean) => {
    if (!form) return;
    setAviso("");
    if (form.titulo.trim().length < 3) return setAviso("Escreva um título com pelo menos 3 letras.");
    if (!form.texto.trim()) return setAviso("Escreva o texto da matéria.");
    if (form.imagem && !form.imagemAlt.trim()) return setAviso("Descreva a imagem em uma frase, para quem usa leitor de tela.");
    setSalvando(true);
    try {
      // Publicar um rascunho pela primeira vez usa a data de agora; matéria já publicada mantém a data.
      await equipeSalvarMateria({ ...form, publicada: publicar, imagem: form.imagem || undefined, publicadaEm: form.publicada ? form.publicadaEm : undefined });
      setAviso(publicar ? "Matéria publicada." : "Rascunho salvo.");
      setForm(null);
      carregar();
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  const subirImagem = async (arquivo: File | undefined) => {
    if (!arquivo || !usuario) return;
    setEnviando(true);
    setAviso("");
    try {
      mudar({ imagem: await enviarFoto(usuario.id, arquivo, setAviso) });
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const excluir = async (id: string) => {
    setAviso("");
    try {
      await equipeExcluirMateria(id);
      setExcluindo(null);
      setAviso("Matéria excluída.");
      carregar();
    } catch (e) {
      setAviso((e as Error).message);
    }
  };

  const guardarDestaque = async (tipo: "talento" | "vaga", ref: string) => {
    setAviso("");
    try {
      await equipeDefinirDestaque(tipo, edicao.semana, ref);
      setAviso(ref ? "Destaque salvo para esta edição." : "Destaque voltou ao automático.");
      carregar();
    } catch (e) {
      setAviso((e as Error).message);
    }
  };

  return (
    <section className="jornal-equipe" aria-label="Jornal">
      <p className="visualmente-oculto" role="status" aria-live="polite">{aviso}</p>
      {aviso && <p className="aviso" role="status">{aviso}</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}

      <div className="cartao bloco">
        <h2 className="h-pequeno">Destaques da edição nº {edicao.numero} (semana de {edicao.data})</h2>
        <p className="suave">Sem escolha, o site revezia entre os alunos disponíveis e usa a vaga em destaque do mural. Só aparecem perfis e vagas reais.</p>
        <div className="linha-campos">
          <div className="campo">
            Talento / perfil da semana
            <Seletor
              aria-label="Talento ou perfil da semana"
              busca
              valor={escTalento}
              onMudar={setEscTalento}
              placeholder="Automático"
              grupos={[{
                opcoes: [
                  { valor: "", rotulo: "Automático", detalhe: "O site reveza entre os alunos disponíveis", destaque: true },
                  ...alunos.map((a) => ({
                    valor: a.slug,
                    rotulo: a.nome,
                    detalhe: a.curso,
                    avatar: (
                      <span className="seletor-avatar" aria-hidden="true">
                        {a.foto ? <ImgSegura src={unsplash(a.foto, 80)} alt="" width={40} height={40} loading="lazy" /> : iniciais(a.nome)}
                      </span>
                    ),
                  })),
                ],
              }]}
            />
          </div>
          <div className="campo">
            Vaga da semana
            <Seletor
              aria-label="Vaga da semana"
              busca
              valor={escVaga}
              onMudar={setEscVaga}
              placeholder="Automática"
              grupos={[{
                opcoes: [
                  { valor: "", rotulo: "Automática", detalhe: "Usa a vaga em destaque do mural", destaque: true },
                  ...vagas.map((v) => ({ valor: v.id, rotulo: v.titulo, detalhe: `${v.empresa} · ${v.tipo}` })),
                ],
              }]}
            />
          </div>
        </div>
        <div className="acoes-linha" style={{ marginTop: 12 }}>
          <button type="button" className="botao botao-contorno" disabled={escTalento === (destaques.talento ?? "")} onClick={() => guardarDestaque("talento", escTalento)}>Salvar talento</button>
          <button type="button" className="botao botao-contorno" disabled={escVaga === (destaques.vaga ?? "")} onClick={() => guardarDestaque("vaga", escVaga)}>Salvar vaga</button>
        </div>
      </div>

      {form ? (
        <form className="cartao bloco jornal-form" onSubmit={(e) => { e.preventDefault(); salvar(form.publicada); }}>
          <h2 className="h-pequeno">{form.id ? "Editar matéria" : "Nova matéria"}</h2>
          <label className="campo"><span>Título</span><input value={form.titulo} maxLength={140} onChange={(e) => mudar({ titulo: e.target.value })} required /></label>
          <label className="campo"><span>Linha fina (resumo de uma ou duas frases)</span><textarea rows={2} value={form.linhaFina} maxLength={280} onChange={(e) => mudar({ linhaFina: e.target.value })} /></label>
          <div className="linha-campos">
            <label className="campo"><span>Editoria</span><input value={form.editoria} maxLength={40} onChange={(e) => mudar({ editoria: e.target.value })} /></label>
            <label className="campo">
              <span>Para quem é</span>
              <select value={form.publico} onChange={(e) => mudar({ publico: e.target.value as Materia["publico"] })}>
                {PUBLICOS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
              </select>
            </label>
          </div>
          <label className="campo">
            <span>Texto ({form.texto.length}/8000). Deixe uma linha em branco entre os parágrafos.</span>
            <textarea rows={12} value={form.texto} maxLength={8000} onChange={(e) => mudar({ texto: e.target.value })} required />
          </label>
          <div className="linha-campos">
            <label className="campo"><span>Autoria (nome)</span><input value={form.autor} maxLength={80} placeholder="Redação Fólium" onChange={(e) => mudar({ autor: e.target.value })} /></label>
            <label className="campo"><span>Curso de quem assina</span><input value={form.autorCurso} maxLength={80} placeholder="Jornalismo" onChange={(e) => mudar({ autorCurso: e.target.value })} /></label>
          </div>
          <div className="campo">
            <span>Imagem (opcional)</span>
            {form.imagem && <ImgSegura className="jornal-miniatura" src={form.imagem} alt={form.imagemAlt || "Imagem da matéria"} width={220} height={124} />}
            <div className="acoes-linha">
              <label className="botao botao-contorno" style={{ cursor: "pointer" }}>
                {enviando ? "Enviando…" : form.imagem ? "Trocar imagem" : "Escolher imagem"}
                <input type="file" accept="image/*" className="visualmente-oculto" disabled={enviando} onChange={(e) => { subirImagem(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {form.imagem && <button type="button" className="botao botao-contorno" onClick={() => mudar({ imagem: "", imagemAlt: "" })}>Tirar imagem</button>}
            </div>
          </div>
          {form.imagem && (
            <label className="campo"><span>Descrição da imagem (para leitores de tela)</span><input value={form.imagemAlt} maxLength={200} onChange={(e) => mudar({ imagemAlt: e.target.value })} /></label>
          )}
          <label className="opcao">
            <input type="checkbox" checked={form.previa} onChange={(e) => mudar({ previa: e.target.checked })} />
            <span>Prévia grátis: contas do plano grátis leem esta matéria inteira</span>
          </label>
          <div className="acoes-linha">
            <button type="button" className="botao botao-primario" disabled={salvando} onClick={() => salvar(true)}>{form.publicada ? "Salvar e manter publicada" : "Publicar"}</button>
            <button type="button" className="botao botao-contorno" disabled={salvando} onClick={() => salvar(false)}>{form.publicada ? "Voltar a rascunho" : "Salvar rascunho"}</button>
            <button type="button" className="botao botao-contorno" disabled={salvando} onClick={() => { setForm(null); setAviso(""); }}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="acoes-linha"><button type="button" className="botao botao-primario" onClick={() => { setForm({ ...VAZIO }); setAviso(""); }}>Escrever matéria</button></div>
      )}

      <div className="equipe-lista">
        {!materias && !erro && <p className="suave">Carregando…</p>}
        {materias && !materias.length && <p className="suave">Nenhuma matéria ainda. Enquanto não houver, o Jornal mostra 3 textos de exemplo para o Premium.</p>}
        {materias?.map((m) => (
          <article key={m.id} className="cartao equipe-item">
            <div className="combinado-topo">
              <span className="selo-status">{m.publicada ? "publicada" : "rascunho"}</span>
              <span className="suave">{m.editoria} · {m.publico === "todos" ? "todos" : m.publico === "colaborador" ? "colaboradores" : "contratantes"}{m.previa ? " · prévia grátis" : ""} · {(m.publicadaEm ? formatarData(m.publicadaEm.slice(0, 10)) : "sem data")}</span>
            </div>
            <h2>{m.titulo}</h2>
            <p className="suave">Por {m.autor}{m.autorCurso ? `, ${m.autorCurso}` : ""}</p>
            <div className="acoes-linha">
              <button type="button" className="botao botao-contorno" onClick={() => { setForm(deMateria(m)); setAviso(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
              {excluindo === m.id ? (
                <>
                  <span>Excluir de vez?</span>
                  <button type="button" className="botao botao-contorno" onClick={() => excluir(m.id)}>Sim, excluir</button>
                  <button type="button" className="botao botao-contorno" onClick={() => setExcluindo(null)}>Não</button>
                </>
              ) : (
                <button type="button" className="botao botao-contorno" onClick={() => setExcluindo(m.id)}>Excluir</button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
