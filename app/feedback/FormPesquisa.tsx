"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useConta } from "@/lib/conta";
import { formatarData } from "@/lib/formato";
import {
  MAIS_AJUDOU,
  enviarPesquisa,
  minhaPesquisa,
  respondeuRecente,
  retirarDepoimento,
  DIAS_ENTRE_RESPOSTAS,
  type Assinatura,
  type MinhaPesquisa,
} from "@/lib/pesquisa";

const NOTAS = [
  { n: 1, rotulo: "Muito ruim" },
  { n: 2, rotulo: "Ruim" },
  { n: 3, rotulo: "Mais ou menos" },
  { n: 4, rotulo: "Boa" },
  { n: 5, rotulo: "Excelente" },
];
const FACILIDADE = [
  { n: 1, rotulo: "Muito difícil" },
  { n: 2, rotulo: "Difícil" },
  { n: 3, rotulo: "Normal" },
  { n: 4, rotulo: "Fácil" },
  { n: 5, rotulo: "Muito fácil" },
];

/**
 * Pesquisa de satisfação curta (1 minuto). O comentário pode virar depoimento só com autorização,
 * e a pessoa pode retirar a autorização depois, aqui mesmo.
 */
export function FormPesquisa({ irParaMensagem }: { irParaMensagem: () => void }) {
  const { conta } = useConta();
  const contratante = conta?.tipo === "contratante";
  const [anterior, setAnterior] = useState<MinhaPesquisa | null | undefined>(undefined);
  const [nota, setNota] = useState<number | null>(null);
  const [recomenda, setRecomenda] = useState<number | null>(null);
  const [facilidade, setFacilidade] = useState<number | null>(null);
  const [maisAjudou, setMaisAjudou] = useState("");
  const [melhorar, setMelhorar] = useState("");
  const [comentario, setComentario] = useState("");
  const [autoriza, setAutoriza] = useState(false);
  const [assinatura, setAssinatura] = useState<Assinatura>("nome");
  const [estado, setEstado] = useState<"" | "enviando" | "enviado">("");
  const [erro, setErro] = useState("");
  const [retirando, setRetirando] = useState(false);

  useEffect(() => {
    let ativo = true;
    minhaPesquisa()
      .then((p) => { if (ativo) setAnterior(p); })
      .catch(() => { if (ativo) setAnterior(null); });
    return () => { ativo = false; };
  }, [estado]);

  if (anterior === undefined) return <p className="suave" style={{ marginTop: 24 }}>Carregando…</p>;

  if (conta && conta.tipo !== "colaborador" && conta.tipo !== "contratante") {
    return (
      <div className="cartao bloco pesquisa-feita">
        <p className="suave">A pesquisa de satisfação é para contas de aluno e de contratante. Use a aba Mensagem para falar com a equipe.</p>
      </div>
    );
  }

  // Já respondeu (agora ou nos últimos 30 dias): agradece e deixa retirar a autorização do depoimento.
  if (estado === "enviado" || respondeuRecente(anterior)) {
    const autorizou = anterior?.autoriza_depoimento;
    const volta = anterior ? new Date(new Date(anterior.criado_em).getTime() + DIAS_ENTRE_RESPOSTAS * 86_400_000).toISOString() : "";
    return (
      <div className="cartao bloco pesquisa-feita">
        <span className="publicar-ok-icone" aria-hidden="true">✓</span>
        <h2 className="h-pequeno">{estado === "enviado" ? "Obrigado! Sua resposta chegou na equipe." : "Você já respondeu a pesquisa deste mês."}</h2>
        <p className="suave">
          {anterior ? `Respondida em ${formatarData(anterior.criado_em.slice(0, 10))}. ` : ""}
          {volta ? `Dá para responder de novo a partir de ${formatarData(volta.slice(0, 10))}.` : ""}
        </p>
        {anterior && (
          <div className="pesquisa-depoimento-status">
            {autorizou ? (
              <>
                <p>
                  Você autorizou usar seu comentário como depoimento
                  {anterior.assinatura === "nome" ? (contratante ? ", com o nome da empresa" : ", com seu nome e curso") : ", sem o seu nome"}.
                  {anterior.publicado_em ? " Ele está na página inicial do Fólium." : " A equipe ainda não publicou."}
                </p>
                <blockquote className="pesquisa-citacao">“{anterior.comentario}”</blockquote>
                <button
                  type="button"
                  className="botao botao-contorno"
                  disabled={retirando}
                  onClick={async () => {
                    setErro("");
                    setRetirando(true);
                    try {
                      await retirarDepoimento(anterior.id);
                      setAnterior({ ...anterior, autoriza_depoimento: false, publicado_em: null });
                    } catch (e) {
                      setErro((e as Error).message);
                    } finally {
                      setRetirando(false);
                    }
                  }}
                >
                  {retirando ? "Retirando…" : "Retirar autorização"}
                </button>
              </>
            ) : (
              <p className="suave">Seu comentário fica só com a equipe e não é usado como depoimento.</p>
            )}
          </div>
        )}
        {erro && <p className="erro" role="alert" style={{ margin: 0 }}>{erro}</p>}
        <div className="trava-acoes">
          <button type="button" className="botao botao-contorno" onClick={irParaMensagem}>Mandar uma mensagem</button>
          <Link href={contratante ? "/painel" : conta?.tipo === "colaborador" ? "/meu-perfil" : "/"} className="botao botao-verde">Voltar</Link>
        </div>
      </div>
    );
  }

  const opcoesAjudou = MAIS_AJUDOU[contratante ? "contratante" : "colaborador"];
  const temComentario = comentario.trim().length > 0;

  return (
    <form
      className="cartao bloco form pesquisa"
      onSubmit={async (e) => {
        e.preventDefault();
        if (nota === null || recomenda === null) {
          setErro(nota === null ? "Escolha uma nota de 1 a 5 para a sua experiência." : "Escolha de 0 a 10 o quanto você recomendaria o Fólium.");
          return;
        }
        setErro("");
        setEstado("enviando");
        try {
          await enviarPesquisa({
            nota,
            recomenda,
            facilidade,
            mais_ajudou: maisAjudou,
            melhorar,
            comentario,
            autoriza_depoimento: temComentario && autoriza,
            assinatura,
          });
          setEstado("enviado");
        } catch (err) {
          setErro((err as Error).message);
          setEstado("");
        }
      }}
    >
      <p className="suave" style={{ margin: 0 }}>Leva 1 minuto. Só as duas primeiras perguntas são obrigatórias.</p>

      <fieldset className="campo">
        <legend>1. Como está sendo sua experiência no Fólium?</legend>
        <div className="opcoes pesquisa-escala">
          {NOTAS.map((o) => (
            <label key={o.n} className="opcao">
              <input type="radio" name="nota" checked={nota === o.n} onChange={() => { setNota(o.n); setErro(""); }} />
              <span><strong>{o.n}</strong> {o.rotulo}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="campo">
        <legend>
          2. De 0 a 10, quanto você recomendaria o Fólium {contratante ? "para outra empresa ou quem contrata" : "para um colega de faculdade"}?
        </legend>
        <div className="opcoes pesquisa-nps">
          {Array.from({ length: 11 }, (_, n) => (
            <label key={n} className="opcao">
              <input type="radio" name="recomenda" checked={recomenda === n} onChange={() => { setRecomenda(n); setErro(""); }} aria-label={`${n} de 10`} />
              {n}
            </label>
          ))}
        </div>
        <span className="ajuda pesquisa-nps-legenda" aria-hidden="true"><span>0 = nada provável</span><span>10 = com certeza</span></span>
      </fieldset>

      <fieldset className="campo">
        <legend>3. Foi fácil fazer o que você queria? <span className="suave">(opcional)</span></legend>
        <div className="opcoes pesquisa-escala">
          {FACILIDADE.map((o) => (
            <label key={o.n} className="opcao">
              <input type="radio" name="facilidade" checked={facilidade === o.n} onChange={() => setFacilidade(o.n)} />
              {o.rotulo}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="campo">
        <legend>4. O que mais te ajudou? <span className="suave">(opcional)</span></legend>
        <div className="opcoes">
          {[...opcoesAjudou, "Outra coisa"].map((o) => (
            <label key={o} className="opcao">
              <input type="radio" name="mais_ajudou" checked={maisAjudou === o} onChange={() => setMaisAjudou(o)} />
              {o}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="campo">
        <span>5. O que faria você usar mais o Fólium? <span className="suave">(opcional)</span></span>
        <textarea value={melhorar} onChange={(e) => setMelhorar(e.target.value)} maxLength={600} rows={3} placeholder="Uma função que falta, algo que atrapalhou, uma ideia…" />
        <span className="ajuda">Fica só com a equipe.</span>
      </label>

      <label className="campo">
        <span>6. Em poucas palavras, como foi sua experiência? <span className="suave">(opcional)</span></span>
        <textarea
          value={comentario}
          onChange={(e) => { setComentario(e.target.value); if (!e.target.value.trim()) setAutoriza(false); }}
          maxLength={600}
          rows={3}
          placeholder={contratante ? "Ex.: Achei uma fotógrafa da região em poucos dias…" : "Ex.: Montei meu portfólio em uma tarde e já mandei o link para um cliente…"}
        />
        <span className="ajuda">{comentario.length}/600 · não coloque telefone, e-mail nem dados de outras pessoas.</span>
      </label>

      <div className={temComentario ? "pesquisa-autorizar" : "pesquisa-autorizar desligado"}>
        <label className="filtro-check">
          <input type="checkbox" checked={autoriza} disabled={!temComentario} onChange={(e) => setAutoriza(e.target.checked)} />
          <span>Autorizo o Fólium a usar este comentário como depoimento no site e na divulgação.</span>
        </label>
        {!temComentario && <p className="ajuda">Escreva um comentário na pergunta 6 para poder autorizar.</p>}
        {autoriza && temComentario && (
          <fieldset className="campo">
            <legend>Como assinar?</legend>
            <div className="opcoes">
              <label className="opcao">
                <input type="radio" name="assinatura" checked={assinatura === "nome"} onChange={() => setAssinatura("nome")} />
                {contratante ? "Com o nome da empresa" : "Com meu nome e curso"}
              </label>
              <label className="opcao">
                <input type="radio" name="assinatura" checked={assinatura === "anonimo"} onChange={() => setAssinatura("anonimo")} />
                {contratante ? "Sem nome (“Contratante”)" : "Sem meu nome (“Estudante de …”)"}
              </label>
            </div>
          </fieldset>
        )}
        <p className="ajuda">
          É opcional e não muda nada na sua conta. A equipe lê antes de publicar e não edita o seu texto. Você pode retirar a
          autorização quando quiser, nesta página: o depoimento sai do site na hora.
        </p>
      </div>

      {erro && <p className="erro" role="alert" style={{ margin: 0 }}>{erro}</p>}
      <button type="submit" className="botao botao-verde" disabled={estado === "enviando"}>
        {estado === "enviando" ? "Enviando…" : "Enviar respostas"}
      </button>
    </form>
  );
}
