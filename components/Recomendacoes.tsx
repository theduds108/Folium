"use client";

import { useCallback, useEffect, useId, useState } from "react";
import {
  RELACOES,
  criarConviteRecomendacao,
  linkDeRecomendacao,
  minhasRecomendacoes,
  responderRecomendacao,
  rotuloRelacao,
  type MinhaRecomendacao,
  type Relacao,
} from "@/lib/recomendacoes";
import { Seletor } from "@/components/Seletor";

const ROTULO_STATUS: Record<string, string> = {
  convite: "Aguardando resposta",
  recebida: "Para aprovar",
  aprovada: "No seu portfólio",
  recusada: "Recusada",
  retirada: "Retirada por quem escreveu",
  removida: "Removida do portfólio",
};

/**
 * No editor do portfólio: o aluno pede recomendação a professores e colegas por um link secreto.
 * O texto só entra no portfólio depois que ele aprova, e ele pode tirar quando quiser.
 */
export function Recomendacoes({ publicado }: { publicado: boolean }) {
  const id = useId();
  const [lista, setLista] = useState<MinhaRecomendacao[] | null>(null);
  const [destino, setDestino] = useState("");
  const [relacao, setRelacao] = useState<Relacao>("professor");
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const carregar = useCallback(async () => {
    try {
      setLista(await minhasRecomendacoes());
    } catch (e) {
      setErro((e as Error).message);
      setLista([]);
    }
  }, []);
  useEffect(() => {
    void carregar();
  }, [carregar]);

  const executar = async (chave: string, fn: () => Promise<void>, ok: string) => {
    setErro("");
    setAviso("");
    setOcupado(chave);
    try {
      await fn();
      await carregar();
      setAviso(ok);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado("");
    }
  };

  const compartilhar = async (r: MinhaRecomendacao) => {
    const url = linkDeRecomendacao(r.codigo);
    const texto = "Oi! Você pode escrever uma recomendação curta sobre o meu trabalho para o meu portfólio no Fólium? Leva uns 3 minutos e não precisa criar conta:";
    try {
      if (navigator.share) {
        await navigator.share({ title: "Recomendação no Fólium", text: texto, url });
        return;
      }
      await navigator.clipboard.writeText(`${texto} ${url}`);
      setAviso("Link copiado. Cole na conversa com a pessoa.");
    } catch {
      /* cancelou o compartilhamento */
    }
  };

  const itens = lista ?? [];
  const paraAprovar = itens.filter((r) => r.status === "recebida").length;
  const aprovadas = itens.filter((r) => r.status === "aprovada").length;

  return (
    <details className="cartao recomendacoes" open={paraAprovar > 0 || undefined}>
      <summary>
        <strong>Recomendações</strong>
        <span className="suave">
          {" "}
          · {aprovadas} no portfólio{paraAprovar > 0 ? ` · ${paraAprovar} para aprovar` : ""}
        </span>
      </summary>
      <p className="suave" style={{ margin: "8px 0 12px" }}>
        Peça a um professor, orientador ou colega para escrever algumas linhas sobre o seu trabalho. Você manda um link, a pessoa escreve sem
        precisar de conta, e <strong>só aparece no portfólio o que você aprovar</strong>. O Fólium não guarda e-mail nem telefone de quem recomenda.
      </p>
      {!publicado && (
        <p className="aviso" role="status">
          As recomendações aprovadas só aparecem para os outros quando o seu portfólio estiver publicado.
        </p>
      )}

      <form
        className="form"
        style={{ gap: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          void executar("novo", async () => {
            await criarConviteRecomendacao(destino, relacao);
            setDestino("");
          }, "Pedido criado. Mande o link para a pessoa.");
        }}
      >
        <label className="campo" htmlFor={`${id}-destino`}>
          Para quem é o pedido? (só você vê)
          <input id={`${id}-destino`} className="entrada" maxLength={60} value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Ex.: Profa. Ana, de Design" />
        </label>
        <div className="campo">
          Quem é essa pessoa para você?
          <Seletor aria-label="Quem é essa pessoa" valor={relacao} onMudar={(v) => setRelacao(v as Relacao)} grupos={[{ opcoes: RELACOES.map((r) => ({ valor: r.valor, rotulo: r.rotulo })) }]} />
        </div>
        <button className="botao botao-primario botao-pequeno" type="submit" disabled={ocupado === "novo"}>
          {ocupado === "novo" ? "Criando…" : "Criar link de pedido"}
        </button>
      </form>

      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="salvo" role="status">{aviso}</p>}

      {itens.length > 0 && (
        <ul className="recomendacoes-lista">
          {itens.map((r) => (
            <li key={r.id} className="recomendacao-item">
              <div className="combinado-topo">
                <strong>{r.status === "convite" || !r.autor_nome ? r.destino || rotuloRelacao(r.relacao) : r.autor_nome}</strong>
                <span className={`selo-status ${r.status === "aprovada" ? "selo-aceito" : r.status === "recebida" ? "selo-pendente" : ""}`}>
                  {r.status === "convite" && new Date(r.expira_em) < new Date() ? "Link vencido" : ROTULO_STATUS[r.status]}
                </span>
              </div>
              {r.autor_cargo && <p className="suave" style={{ margin: "2px 0" }}>{r.autor_cargo} · {rotuloRelacao(r.relacao)}</p>}
              {(r.status === "recebida" || r.status === "aprovada") && <blockquote className="recomendacao-texto">{r.texto}</blockquote>}
              <div className="combinado-acoes">
                {r.status === "convite" && new Date(r.expira_em) >= new Date() && (
                  <button type="button" className="botao botao-contorno botao-pequeno" onClick={() => void compartilhar(r)}>
                    Copiar ou compartilhar o link
                  </button>
                )}
                {r.status === "recebida" && (
                  <>
                    <button type="button" className="botao botao-primario botao-pequeno" disabled={!!ocupado} onClick={() => void executar(r.id, () => responderRecomendacao(r.id, "aprovar"), "Recomendação aprovada. Ela já aparece no seu portfólio publicado.")}>
                      Aprovar e mostrar no portfólio
                    </button>
                    <button type="button" className="botao botao-contorno botao-pequeno" disabled={!!ocupado} onClick={() => void executar(r.id, () => responderRecomendacao(r.id, "recusar"), "Recomendação recusada. O texto foi apagado.")}>
                      Recusar
                    </button>
                  </>
                )}
                {r.status === "aprovada" && (
                  <button type="button" className="botao botao-contorno botao-pequeno" disabled={!!ocupado} onClick={() => void executar(r.id, () => responderRecomendacao(r.id, "remover"), "Tirei do portfólio e apaguei o texto.")}>
                    Tirar do portfólio
                  </button>
                )}
                {(r.status === "convite" || r.status === "recusada" || r.status === "retirada" || r.status === "removida") && (
                  <button type="button" className="link-denuncia" disabled={!!ocupado} onClick={() => void executar(r.id, () => responderRecomendacao(r.id, "apagar"), "Apagado da lista.")}>
                    {r.status === "convite" ? "Cancelar pedido" : "Apagar da lista"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
