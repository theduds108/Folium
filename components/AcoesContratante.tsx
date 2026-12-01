"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Aluno } from "@/lib/data";
import { minhasVagas, type MinhaVaga } from "@/lib/repositorio";
import { convidar, proporCombinado } from "@/lib/negocios";
import { MAX_MENSAGEM, iniciarConversa } from "@/lib/mensagens";
import { mascaraReais } from "@/lib/formato";
import { registrarEstagio, validarEstagio, type Modalidade } from "@/lib/estagios";

/**
 * No portfólio, para quem contrata: convidar o aluno para uma vaga e propor um combinado por escrito.
 * Os formulários abrem aqui mesmo, sem sair da página.
 */
export function AcoesContratante({ aluno }: { aluno: Aluno }) {
  const [aberto, setAberto] = useState<null | "mensagem" | "convite" | "combinado" | "estagio">(null);
  const [vagas, setVagas] = useState<MinhaVaga[] | null>(null);
  const primeiroNome = aluno.nome.split(" ")[0];

  useEffect(() => {
    if (!aberto || vagas) return;
    minhasVagas().then((l) => setVagas(l.filter((v) => v.status === "aprovada")), () => setVagas([]));
  }, [aberto, vagas]);

  return (
    <div className="acoes-contratante">
      <div className="acoes-contratante-botoes">
        <button type="button" className="botao botao-primario" aria-expanded={aberto === "mensagem"} onClick={() => setAberto(aberto === "mensagem" ? null : "mensagem")}>
          Enviar mensagem
        </button>
        <button type="button" className="botao botao-contorno" aria-expanded={aberto === "convite"} onClick={() => setAberto(aberto === "convite" ? null : "convite")}>
          Convidar para uma vaga
        </button>
        <button type="button" className="botao botao-contorno" aria-expanded={aberto === "combinado"} onClick={() => setAberto(aberto === "combinado" ? null : "combinado")}>
          Propor um combinado
        </button>
        <button type="button" className="botao botao-contorno" aria-expanded={aberto === "estagio"} onClick={() => setAberto(aberto === "estagio" ? null : "estagio")}>
          Registrar um estágio
        </button>
      </div>
      {aberto === "mensagem" && <FormMensagem aluno={aluno} primeiroNome={primeiroNome} />}
      {aberto === "convite" && <FormConvite aluno={aluno} vagas={vagas} primeiroNome={primeiroNome} onFechar={() => setAberto(null)} />}
      {aberto === "combinado" && <FormCombinado aluno={aluno} vagas={vagas} primeiroNome={primeiroNome} onFechar={() => setAberto(null)} />}
      {aberto === "estagio" && <FormEstagio aluno={aluno} vagas={vagas} primeiroNome={primeiroNome} onFechar={() => setAberto(null)} />}
    </div>
  );
}

function FormConvite({ aluno, vagas, primeiroNome, onFechar }: { aluno: Aluno; vagas: MinhaVaga[] | null; primeiroNome: string; onFechar: () => void }) {
  const [vaga, setVaga] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);

  if (feito)
    return (
      <p className="aviso" role="status">
        Convite enviado. {primeiroNome} vê o convite no mural de vagas. <button type="button" className="link-texto" onClick={onFechar}>Fechar</button>
      </p>
    );
  if (vagas === null) return <p className="suave">Carregando suas vagas…</p>;
  if (!vagas.length)
    return (
      <p className="suave">
        Você ainda não tem vaga aprovada para convidar. <Link href="/publicar">Publicar uma vaga</Link>
      </p>
    );

  return (
    <form
      className="form form-compacto"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!vaga || !aluno.id) return;
        setEnviando(true);
        setErro("");
        try {
          await convidar(vaga, aluno.id, mensagem);
          setFeito(true);
        } catch (err) {
          setErro((err as Error).message);
        } finally {
          setEnviando(false);
        }
      }}
    >
      <label className="campo">
        Qual vaga
        <select value={vaga} onChange={(e) => setVaga(e.target.value)} required>
          <option value="">Escolha</option>
          {vagas.map((v) => (
            <option key={v.id} value={v.id}>{v.titulo}</option>
          ))}
        </select>
      </label>
      <label className="campo">
        Recado (opcional)
        <textarea value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={400} rows={3} placeholder={`Ex.: Gostei muito do seu trabalho, ${primeiroNome}. Topa conversar?`} />
      </label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" className="botao botao-primario" disabled={enviando || !vaga}>{enviando ? "Enviando…" : "Enviar convite"}</button>
    </form>
  );
}

function FormCombinado({ aluno, vagas, primeiroNome, onFechar }: { aluno: Aluno; vagas: MinhaVaga[] | null; primeiroNome: string; onFechar: () => void }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [c, setC] = useState({ titulo: "", escopo: "", prazo: "", valor: "", sinal: "50% no início, 50% na entrega", pagamento: "Pix", ajustes: "2 rodadas de ajustes", oportunidade_id: "" });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);
  const mudar = (k: keyof typeof c, v: string) => setC((x) => ({ ...x, [k]: v }));

  if (feito)
    return (
      <p className="aviso" role="status">
        Proposta enviada. Quando {primeiroNome} aceitar, o combinado aparece em <Link href="/combinados">Combinados</Link>.{" "}
        <button type="button" className="link-texto" onClick={onFechar}>Fechar</button>
      </p>
    );

  return (
    <form
      className="form form-compacto"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!aluno.id) return;
        setEnviando(true);
        setErro("");
        try {
          await proporCombinado({ ...c, perfil_id: aluno.id, oportunidade_id: c.oportunidade_id || null });
          setFeito(true);
        } catch (err) {
          setErro((err as Error).message);
        } finally {
          setEnviando(false);
        }
      }}
    >
      <p className="ajuda" style={{ margin: 0 }}>
        Tudo combinado por escrito evita mal-entendido e calote. {primeiroNome} recebe e aceita (ou recusa) no Fólium.
      </p>
      <label className="campo">
        O que vai ser feito
        <input value={c.titulo} onChange={(e) => mudar("titulo", e.target.value)} required minLength={3} maxLength={100} placeholder="Ex.: Logo da Padaria Sol" />
      </label>
      <label className="campo">
        O que está incluso
        <textarea value={c.escopo} onChange={(e) => mudar("escopo", e.target.value)} required minLength={10} maxLength={1500} rows={4} placeholder="Ex.: 3 propostas de logo, paleta de cores e arquivos em PNG, PDF e vetor." />
      </label>
      <div className="linha-dupla">
        <label className="campo">
          Valor total
          <input value={c.valor} onChange={(e) => mudar("valor", mascaraReais(e.target.value))} required inputMode="numeric" placeholder="R$ 0" />
        </label>
        <label className="campo">
          Entrega até
          <input type="date" value={c.prazo} min={hoje} onChange={(e) => mudar("prazo", e.target.value)} />
        </label>
      </div>
      <div className="linha-dupla">
        <label className="campo">
          Sinal
          <input value={c.sinal} onChange={(e) => mudar("sinal", e.target.value)} maxLength={40} />
        </label>
        <label className="campo">
          Forma de pagamento
          <input value={c.pagamento} onChange={(e) => mudar("pagamento", e.target.value)} maxLength={200} />
        </label>
      </div>
      <label className="campo">
        Ajustes inclusos
        <input value={c.ajustes} onChange={(e) => mudar("ajustes", e.target.value)} maxLength={200} />
      </label>
      {vagas && vagas.length > 0 && (
        <label className="campo">
          Ligado a uma vaga (opcional)
          <select value={c.oportunidade_id} onChange={(e) => mudar("oportunidade_id", e.target.value)}>
            <option value="">Nenhuma</option>
            {vagas.map((v) => <option key={v.id} value={v.id}>{v.titulo}</option>)}
          </select>
        </label>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" className="botao botao-primario" disabled={enviando}>{enviando ? "Enviando…" : "Enviar proposta"}</button>
    </form>
  );
}

function FormMensagem({ aluno, primeiroNome }: { aluno: Aluno; primeiroNome: string }) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [conversa, setConversa] = useState("");

  if (conversa)
    return (
      <p className="aviso" role="status">
        Mensagem enviada. {primeiroNome} responde por aqui. <Link href={`/mensagens/?c=${conversa}`}>Abrir a conversa</Link>
      </p>
    );
  return (
    <form
      className="form form-compacto"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!texto.trim() || !aluno.id) return;
        setEnviando(true);
        setErro("");
        try {
          setConversa(await iniciarConversa(aluno.id, texto));
        } catch (err) {
          setErro((err as Error).message);
        } finally {
          setEnviando(false);
        }
      }}
    >
      <label className="campo">
        Mensagem para {primeiroNome}
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={MAX_MENSAGEM} rows={4} required placeholder="Apresente-se e conte o que precisa. Sem telefone nem e-mail: a conversa fica aqui, dentro do Fólium." />
      </label>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" className="botao botao-primario" disabled={enviando || !texto.trim()}>{enviando ? "Enviando…" : "Enviar mensagem"}</button>
    </form>
  );
}

function FormEstagio({ aluno, vagas, primeiroNome, onFechar }: { aluno: Aluno; vagas: MinhaVaga[] | null; primeiroNome: string; onFechar: () => void }) {
  const [c, setC] = useState({
    modalidade: "nao_obrigatorio" as Modalidade, area: "", atividades: "", instituicao: "", curso: aluno.curso ?? "", supervisor: "",
    horas_dia: "4", horas_semana: "20", inicio: "", fim: "", bolsa: "", auxilio_transporte: "", seguro: false, oportunidade_id: "",
  });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);
  const mudar = (k: keyof typeof c, v: string | boolean) => setC((x) => ({ ...x, [k]: v }));

  if (feito)
    return (
      <p className="aviso" role="status">
        Estágio registrado. Quando {primeiroNome} conferir e aceitar, ele aparece em <Link href="/estagios">Estágios</Link>, com o modelo de termo para imprimir.{" "}
        <button type="button" className="link-texto" onClick={onFechar}>Fechar</button>
      </p>
    );

  return (
    <form
      className="form form-compacto"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!aluno.id) return;
        const dados = { ...c, horas_dia: Number(c.horas_dia), horas_semana: Number(c.horas_semana), perfil_id: aluno.id, oportunidade_id: c.oportunidade_id || null };
        const problema = validarEstagio(dados);
        if (problema) return setErro(problema);
        setEnviando(true);
        setErro("");
        try {
          await registrarEstagio(dados);
          setFeito(true);
        } catch (err) {
          setErro((err as Error).message);
        } finally {
          setEnviando(false);
        }
      }}
    >
      <p className="ajuda" style={{ margin: 0 }}>
        O Fólium só organiza o estágio. Ele não emite contrato nem substitui a faculdade: o termo oficial é assinado com a instituição de ensino.
        Não digite CPF, RG nem endereço aqui.
      </p>
      <label className="campo">
        Tipo de estágio
        <select value={c.modalidade} onChange={(e) => mudar("modalidade", e.target.value)}>
          <option value="nao_obrigatorio">Não obrigatório (com bolsa)</option>
          <option value="obrigatorio">Obrigatório (exigido pelo curso)</option>
        </select>
      </label>
      <label className="campo">
        Área do estágio
        <input value={c.area} onChange={(e) => mudar("area", e.target.value)} required minLength={3} maxLength={100} placeholder="Ex.: Comunicação e redes sociais" />
      </label>
      <label className="campo">
        Atividades
        <textarea value={c.atividades} onChange={(e) => mudar("atividades", e.target.value)} required minLength={10} maxLength={1500} rows={4} placeholder="Ex.: Criar posts, ajudar na pauta e acompanhar métricas." />
      </label>
      <div className="linha-dupla">
        <label className="campo">
          Faculdade
          <input value={c.instituicao} onChange={(e) => mudar("instituicao", e.target.value)} required minLength={2} maxLength={120} />
        </label>
        <label className="campo">
          Curso
          <input value={c.curso} onChange={(e) => mudar("curso", e.target.value)} maxLength={100} />
        </label>
      </div>
      <label className="campo">
        Supervisor na empresa (nome)
        <input value={c.supervisor} onChange={(e) => mudar("supervisor", e.target.value)} required minLength={3} maxLength={120} />
      </label>
      <div className="linha-dupla">
        <label className="campo">
          Horas por dia (até 6)
          <input value={c.horas_dia} onChange={(e) => mudar("horas_dia", e.target.value.replace(/\D/g, ""))} required inputMode="numeric" />
        </label>
        <label className="campo">
          Horas por semana (até 30)
          <input value={c.horas_semana} onChange={(e) => mudar("horas_semana", e.target.value.replace(/\D/g, ""))} required inputMode="numeric" />
        </label>
      </div>
      <div className="linha-dupla">
        <label className="campo">
          Início
          <input type="date" value={c.inicio} onChange={(e) => mudar("inicio", e.target.value)} required />
        </label>
        <label className="campo">
          Fim (até 2 anos)
          <input type="date" value={c.fim} min={c.inicio} onChange={(e) => mudar("fim", e.target.value)} required />
        </label>
      </div>
      <div className="linha-dupla">
        <label className="campo">
          Bolsa {c.modalidade === "obrigatorio" ? "(opcional)" : ""}
          <input value={c.bolsa} onChange={(e) => mudar("bolsa", mascaraReais(e.target.value))} inputMode="numeric" placeholder="R$ 0" maxLength={40} />
        </label>
        <label className="campo">
          Auxílio-transporte {c.modalidade === "obrigatorio" ? "(opcional)" : ""}
          <input value={c.auxilio_transporte} onChange={(e) => mudar("auxilio_transporte", e.target.value)} maxLength={60} placeholder="Ex.: R$ 200 ou vale" />
        </label>
      </div>
      <label className="campo campo-marcar">
        <input type="checkbox" checked={c.seguro} onChange={(e) => mudar("seguro", e.target.checked)} />
        Confirmo que haverá seguro contra acidentes pessoais, pago pela empresa ou pela faculdade.
      </label>
      {vagas && vagas.length > 0 && (
        <label className="campo">
          Ligado a uma vaga (opcional)
          <select value={c.oportunidade_id} onChange={(e) => mudar("oportunidade_id", e.target.value)}>
            <option value="">Nenhuma</option>
            {vagas.map((v) => <option key={v.id} value={v.id}>{v.titulo}</option>)}
          </select>
        </label>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" className="botao botao-primario" disabled={enviando}>{enviando ? "Registrando…" : "Registrar estágio"}</button>
    </form>
  );
}
