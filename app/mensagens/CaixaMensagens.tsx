"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useConta } from "@/lib/conta";
import { formatarData } from "@/lib/formato";
import {
  AVISO_MENSAGENS_LIDAS,
  MAX_MENSAGEM,
  bloquearNaConversa,
  enviarMensagem,
  lerConversa,
  minhasConversas,
  type Conversa,
  type Mensagem,
} from "@/lib/mensagens";
import { DenunciarPessoa } from "@/components/seguranca/DenunciarPessoa";

function hora(iso: string) {
  const d = new Date(iso);
  const hoje = new Date();
  const h = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === hoje.toDateString() ? h : `${formatarData(iso)} ${h}`;
}

export function CaixaMensagens() {
  const { conta } = useConta();
  const params = useSearchParams();
  const [lista, setLista] = useState<Conversa[] | null>(null);
  const [erro, setErro] = useState("");
  const [aberta, setAberta] = useState<string | null>(params.get("c"));
  const id = conta?.id;

  const carregar = useCallback(() => {
    minhasConversas().then((l) => { setLista(l); setErro(""); }, (e) => { setErro((e as Error).message); setLista((a) => a ?? []); });
  }, []);

  useEffect(() => {
    if (!id) return;
    carregar();
    const t = window.setInterval(() => document.visibilityState !== "hidden" && carregar(), 30000);
    return () => window.clearInterval(t);
  }, [id, carregar]);

  if (!conta) return null;
  if (lista === null) return <p className="suave">Carregando…</p>;
  const atual = lista.find((c) => c.id === aberta) ?? null;
  const contratante = conta.tipo === "contratante";

  return (
    <div className={`mensagens ${atual ? "com-conversa" : ""} ${!lista.length && !erro ? "sem-conversas" : ""}`}>
      <aside className="mensagens-lista" aria-label="Suas conversas">
        {erro && <p className="erro" role="alert">{erro} <button type="button" className="link-texto" onClick={carregar}>Tentar de novo</button></p>}
        {!lista.length && !erro && (
          <div className="cartao mensagens-sem-conversas">
            {contratante ? (
              <p>Para começar uma conversa, abra o portfólio de um aluno em <Link href="/talentos">Talentos</Link> e clique em <strong>Enviar mensagem</strong>.</p>
            ) : (
              <p>Quando um contratante aprovado pela equipe te escrever, a conversa aparece aqui. Você nunca precisa passar telefone nem e-mail.</p>
            )}
          </div>
        )}
        <ul>
          {lista.map((c) => (
            <li key={c.id}>
              <button type="button" className={`mensagens-item ${c.id === aberta ? "ativo" : ""}`} aria-current={c.id === aberta ? "true" : undefined} onClick={() => setAberta(c.id)}>
                <span className="mensagens-item-topo">
                  <strong>{c.outro_nome}</strong>
                  {c.nao_lidas > 0 && <span className="selo-novas" aria-label={`${c.nao_lidas} novas`}>{c.nao_lidas > 9 ? "9+" : c.nao_lidas}</span>}
                </span>
                {c.vaga_titulo && <span className="ajuda">Vaga: {c.vaga_titulo}</span>}
                <span className="suave mensagens-previa">{c.ultima_texto ? `${c.ultima_minha ? "Você: " : ""}${c.ultima_texto}` : "Sem mensagens"}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      {(atual || lista.length > 0 || erro) && (
        <section className="mensagens-conversa" aria-label="Conversa">
          {atual ? (
            <Conversa key={atual.id} c={atual} userId={conta.id} onVoltar={() => setAberta(null)} onMudou={carregar} />
          ) : (
            <p className="suave mensagens-vazio">Escolha uma conversa ao lado.</p>
          )}
        </section>
      )}
    </div>
  );
}

function Conversa({ c, userId, onVoltar, onMudou }: { c: Conversa; userId: string; onVoltar: () => void; onMudou: () => void }) {
  const [msgs, setMsgs] = useState<Mensagem[] | null>(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const fim = useRef<HTMLDivElement>(null);

  const ler = useCallback(() => {
    lerConversa(c.id).then((m) => {
      setMsgs(m);
      window.dispatchEvent(new Event(AVISO_MENSAGENS_LIDAS));
    }, (e) => setErro((e as Error).message));
  }, [c.id]);

  useEffect(() => {
    ler();
    const t = window.setInterval(() => document.visibilityState !== "hidden" && ler(), 20000);
    return () => window.clearInterval(t);
  }, [ler]);

  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [msgs?.length]);

  const livre = c.pode_escrever && !c.bloqueei && !c.espera_resposta;

  return (
    <div className="cartao conversa">
      <header className="conversa-topo">
        <button type="button" className="link-texto conversa-voltar" onClick={onVoltar}>← Conversas</button>
        <div>
          <h2 className="h-pequeno" style={{ margin: 0 }}>{c.outro_nome}</h2>
          {c.vaga_titulo && <span className="ajuda">Sobre a vaga: {c.vaga_titulo}</span>}
        </div>
        <div className="conversa-acoes">
          {c.sou_contratante && c.outro_slug && <Link href={`/perfil/?u=${c.outro_slug}`} className="link-texto">Ver portfólio</Link>}
          <DenunciarPessoa ligacao={{ conversa_id: c.id }} userId={userId} souContratante={c.sou_contratante} nomeOutro={c.outro_nome} rotulo="Denunciar" onEnviado={onMudou} />
          <button
            type="button"
            className="link-denuncia"
            onClick={async () => {
              if (!c.bloqueei && !window.confirm(`Bloquear ${c.outro_nome}? Vocês deixam de trocar mensagens, convites e propostas. Você pode desbloquear depois.`)) return;
              try { await bloquearNaConversa(c.id, !c.bloqueei); onMudou(); } catch (e) { setErro((e as Error).message); }
            }}
          >
            {c.bloqueei ? "Desbloquear" : "Bloquear"}
          </button>
        </div>
      </header>

      <div className="conversa-mensagens" role="log" aria-live="polite" aria-label={`Mensagens com ${c.outro_nome}`}>
        {msgs === null && !erro && <p className="suave">Carregando…</p>}
        {msgs?.map((m) => (
          <p key={m.id} className={`balao ${m.minha ? "balao-minha" : "balao-outro"}`}>
            <span className="balao-texto">{m.texto}</span>
            <span className="balao-hora">{hora(m.criada_em)}</span>
          </p>
        ))}
        <div ref={fim} />
      </div>

      {erro && <p className="erro" role="alert">{erro}</p>}
      {c.bloqueei ? (
        <p className="aviso">Você bloqueou {c.outro_nome}. Desbloqueie para voltar a conversar.</p>
      ) : !c.pode_escrever ? (
        <p className="aviso">Essa conversa não está disponível para novas mensagens.</p>
      ) : c.espera_resposta ? (
        <p className="aviso">Você já mandou 3 mensagens. Quando {c.outro_nome} responder, você continua por aqui.</p>
      ) : null}
      {livre && (
        <form
          className="conversa-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!texto.trim() || enviando) return;
            setEnviando(true);
            setErro("");
            try {
              await enviarMensagem(c.id, texto);
              setTexto("");
              ler();
              onMudou();
            } catch (err) {
              setErro((err as Error).message);
            } finally {
              setEnviando(false);
            }
          }}
        >
          <label className="campo" style={{ flex: 1 }}>
            <span className="sr-only">Sua mensagem</span>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={MAX_MENSAGEM} rows={2} placeholder="Escreva sua mensagem" />
          </label>
          <button type="submit" className="botao botao-primario" disabled={enviando || !texto.trim()}>{enviando ? "Enviando…" : "Enviar"}</button>
        </form>
      )}
      <p className="ajuda" style={{ margin: 0 }}>
        Não passe senha, código nem dados de banco. Se pedirem pagamento antes do trabalho, denuncie. <Link href="/conduta">Código de conduta</Link>
      </p>
    </div>
  );
}
