"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { TEXTO_MAX, TEXTO_MIN, enviarRecomendacao, retirarRecomendacao, rotuloRelacao, verConvite, type ConviteVisto } from "@/lib/recomendacoes";

/**
 * Página aberta por quem recebeu o link de um aluno. Não precisa de conta: o código do link (longo e secreto)
 * é a chave. Só mostramos o primeiro nome e o curso de quem pediu; o e-mail de quem escreve nunca é pedido.
 */
export function FormRecomendar() {
  const codigo = useSearchParams().get("c") ?? "";
  const id = useId();
  const [convite, setConvite] = useState<ConviteVisto | null | undefined>(undefined);
  const [falhou, setFalhou] = useState("");
  const [nome, setNome] = useState("");
  const [cargo, setCargo] = useState("");
  const [texto, setTexto] = useState("");
  const [ciente, setCiente] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [fim, setFim] = useState<"" | "enviada" | "retirada">("");

  useEffect(() => {
    if (!codigo) {
      setConvite(null);
      return;
    }
    let ativo = true;
    verConvite(codigo).then(
      (c) => {
        if (!ativo) return;
        setConvite(c);
        if (c) {
          setNome(c.autor_nome);
          setCargo(c.autor_cargo);
          setTexto(c.texto);
        }
      },
      (e: Error) => {
        if (ativo) setFalhou(e.message);
      }
    );
    return () => {
      ativo = false;
    };
  }, [codigo]);

  if (falhou)
    return (
      <div className="cartao pagina-estreita" role="alert">
        <h1 style={{ fontSize: "var(--t-tit-m)" }}>Não deu para abrir o pedido</h1>
        <p className="suave">{falhou}</p>
      </div>
    );
  if (convite === undefined) return <p className="suave" role="status">Abrindo o pedido…</p>;

  if (convite === null)
    return (
      <div className="cartao pagina-estreita">
        <h1 style={{ fontSize: "var(--t-tit-m)" }}>Este link não é válido</h1>
        <p className="suave">Ele pode ter sido cancelado ou copiado errado. Peça para o aluno mandar o link de novo.</p>
        <Link href="/" className="botao botao-contorno">Conhecer o Fólium</Link>
      </div>
    );

  const encerrado = !["convite", "recebida", "aprovada"].includes(convite.status);
  if (fim || encerrado || convite.expirado)
    return (
      <div className="cartao pagina-estreita" role="status">
        <h1 style={{ fontSize: "var(--t-tit-m)" }}>
          {fim === "enviada" ? "Recomendação enviada" : fim === "retirada" || convite.status === "retirada" ? "Recomendação retirada" : convite.expirado ? "Este link venceu" : "Este pedido foi encerrado"}
        </h1>
        <p className="suave">
          {fim === "enviada"
            ? `Obrigado! ${convite.aluno} vai ler o seu texto e decidir se mostra no portfólio. Se mudar de ideia, abra este mesmo link e retire a recomendação.`
            : fim === "retirada" || convite.status === "retirada"
              ? "O seu texto foi apagado e não aparece mais no Fólium."
              : "Se ainda quiser recomendar, peça para o aluno mandar um link novo."}
        </p>
        <Link href="/" className="botao botao-contorno">Conhecer o Fólium</Link>
      </div>
    );

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      await enviarRecomendacao(codigo, nome, cargo, texto);
      setFim("enviada");
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  const retirar = async () => {
    if (!window.confirm("Retirar a sua recomendação? O texto será apagado.")) return;
    setErro("");
    try {
      await retirarRecomendacao(codigo);
      setFim("retirada");
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  const jaEnviada = convite.status === "recebida" || convite.status === "aprovada";
  return (
    <div className="cartao pagina-estreita">
      <p className="rotulo-mini">{rotuloRelacao(convite.relacao)} · {convite.curso}</p>
      <h1 style={{ fontSize: "var(--t-tit-m)" }}>{convite.aluno} pediu uma recomendação sua</h1>
      <p className="suave">
        Escreva algumas linhas sobre como foi trabalhar ou estudar com {convite.aluno}. Se {convite.aluno} aprovar, o texto aparece no
        portfólio do Fólium com o seu nome e o seu cargo. Não precisa criar conta.
      </p>
      {jaEnviada && (
        <p className="aviso" role="status">
          {convite.status === "aprovada" ? "Esta recomendação já está no portfólio." : "Você já enviou um texto, que espera a aprovação."} Se quiser, edite abaixo e envie de novo, ou retire.
        </p>
      )}
      <form className="form" onSubmit={enviar}>
        <label className="campo" htmlFor={`${id}-nome`}>
          Seu nome
          <input id={`${id}-nome`} className="entrada" required minLength={2} maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
        </label>
        <label className="campo" htmlFor={`${id}-cargo`}>
          Seu cargo ou ligação com {convite.aluno} (opcional)
          <input id={`${id}-cargo`} className="entrada" maxLength={100} value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ex.: Professora de Design na UNISAGRADO" />
        </label>
        <label className="campo" htmlFor={`${id}-texto`}>
          Sua recomendação
          <textarea id={`${id}-texto`} className="entrada" required minLength={TEXTO_MIN} maxLength={TEXTO_MAX} rows={7} value={texto} onChange={(e) => setTexto(e.target.value)} />
          <span className="suave">{texto.trim().length}/{TEXTO_MAX} · mínimo de {TEXTO_MIN} letras. Não coloque links, e-mails nem telefones.</span>
        </label>
        <label className="opcao">
          <input type="checkbox" checked={ciente} onChange={(e) => setCiente(e.target.checked)} required />
          <span>
            Entendo que meu nome, meu cargo e o texto vão aparecer no portfólio de {convite.aluno} se {convite.aluno} aprovar, e que posso retirar
            quando quiser por este link. O Fólium não guarda meu e-mail nem meu telefone.
          </span>
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit" className="botao botao-primario" disabled={enviando || !ciente}>
          {enviando ? "Enviando…" : jaEnviada ? "Enviar de novo" : "Enviar recomendação"}
        </button>
        {jaEnviada && (
          <button type="button" className="link-denuncia" onClick={retirar}>
            Retirar a minha recomendação
          </button>
        )}
      </form>
    </div>
  );
}
