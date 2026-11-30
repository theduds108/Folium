"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useConta } from "@/lib/conta";
import { formatarData } from "@/lib/formato";
import {
  NOME_MODALIDADE,
  NOME_STATUS_ESTAGIO,
  anotarHoras,
  apagarHoras,
  confirmarHoras,
  horasDoEstagio,
  lembretes,
  meusEstagios,
  mudarEstagio,
  segundaDaSemana,
  semanasSemAnotar,
  type AcaoEstagio,
  type Estagio,
  type HorasSemana,
} from "@/lib/estagios";

export function AvisoEstagio() {
  return (
    <p className="aviso" role="note">
      <strong>Importante:</strong> o Fólium não é agente de integração e não emite contrato com valor jurídico. Aqui você organiza o
      estágio e imprime um <em>modelo</em> de termo. O termo oficial é assinado com a sua faculdade, que também guarda a via oficial.
      Não envie CPF, RG nem endereço pelo site.
    </p>
  );
}

export function ListaEstagios() {
  const { conta } = useConta();
  const [lista, setLista] = useState<Estagio[] | null>(null);
  const [erro, setErro] = useState("");
  const [versao, setVersao] = useState(0);
  const contratante = conta?.tipo === "contratante";
  const id = conta?.id;
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    if (!id) return;
    let ativo = true;
    setErro("");
    meusEstagios().then(
      (l) => ativo && setLista(l),
      (e) => ativo && (setErro((e as Error).message), setLista([])),
    );
    return () => {
      ativo = false;
    };
  }, [id, versao]);

  if (!conta) return null;
  if (lista === null) return <p className="suave">Carregando…</p>;

  return (
    <div className="combinados estagios-lista">
      <AvisoEstagio />
      {erro && (
        <p className="erro" role="alert">
          {erro} <button type="button" className="link-texto" onClick={recarregar}>Tentar de novo</button>
        </p>
      )}
      {!lista.length && !erro && (
        <div className="cartao combinado-vazio">
          {contratante ? (
            <p>
              Para registrar um estágio, abra o portfólio do aluno em <Link href="/talentos">Talentos</Link> e clique em
              <strong> Registrar um estágio</strong>.
            </p>
          ) : (
            <p>Quando uma empresa registrar um estágio com você, ele aparece aqui para você conferir e aceitar.</p>
          )}
        </div>
      )}
      {lista.map((e) => (
        <CartaoEstagio key={e.id} e={e} souContratante={contratante} onMudou={recarregar} />
      ))}
    </div>
  );
}

function CartaoEstagio({ e, souContratante, onMudou }: { e: Estagio; souContratante: boolean; onMudou: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [horas, setHoras] = useState<HorasSemana[] | null>(null);
  const [verTermo, setVerTermo] = useState(false);
  const [versaoHoras, setVersaoHoras] = useState(0);
  const mudouHoras = () => setVersaoHoras((v) => v + 1);
  const aluno = e.perfil?.nome ?? "Aluno";
  const ativo = e.status === "aceito";

  useEffect(() => {
    if (e.status !== "aceito" && e.status !== "encerrado") return;
    let vivo = true;
    horasDoEstagio(e.id).then((h) => vivo && setHoras(h), () => vivo && setHoras([]));
    return () => {
      vivo = false;
    };
  }, [e.id, e.status, versaoHoras]);

  const agir = async (acao: AcaoEstagio) => {
    setOcupado(true);
    setErro("");
    try {
      await mudarEstagio(e.id, acao);
      onMudou();
    } catch (x) {
      setErro((x as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  const imprimir = () => {
    const corpo = document.body;
    const cartao = document.getElementById(`est-${e.id}`);
    corpo.classList.add("imprimindo-termo");
    cartao?.classList.add("imprimindo");
    const limpar = () => {
      corpo.classList.remove("imprimindo-termo");
      cartao?.classList.remove("imprimindo");
      window.removeEventListener("afterprint", limpar);
    };
    window.addEventListener("afterprint", limpar);
    window.print();
  };

  const minhaAssinatura = souContratante ? e.termo_empresa_em : e.termo_aluno_em;
  const avisos = lembretes(e);
  const pendentes = horas && !souContratante ? semanasSemAnotar(e, horas) : 0;
  const paraConfirmar = horas && souContratante ? horas.filter((h) => !h.confirmado_em).length : 0;

  return (
    <article id={`est-${e.id}`} className="cartao combinado" aria-labelledby={`estt-${e.id}`}>
      <div className="combinado-topo so-tela">
        <span className={`selo-status selo-${e.status === "aceito" ? "aceito" : e.status}`}>{NOME_STATUS_ESTAGIO[e.status]}</span>
        <span className="suave">Registrado em {formatarData(e.criado_em.slice(0, 10))}</span>
      </div>
      <h2 id={`estt-${e.id}`} className="so-tela">Estágio em {e.area}</h2>
      <p className="suave combinado-partes so-tela">
        {e.contratante_nome} e{" "}
        {e.perfil?.slug ? <Link href={`/perfil/?u=${e.perfil.slug}`}>{aluno}</Link> : aluno}
      </p>
      <dl className="combinado-ficha so-tela">
        <div><dt>Tipo</dt><dd>{NOME_MODALIDADE[e.modalidade]}</dd></div>
        <div><dt>Atividades</dt><dd>{e.atividades}</dd></div>
        <div><dt>Faculdade</dt><dd>{e.instituicao}{e.curso ? ` · ${e.curso}` : ""}</dd></div>
        <div><dt>Supervisor</dt><dd>{e.supervisor}</dd></div>
        <div><dt>Jornada</dt><dd>{e.horas_dia} h por dia · {e.horas_semana} h por semana</dd></div>
        <div><dt>Período</dt><dd>{formatarData(e.inicio)} a {formatarData(e.fim)}</dd></div>
        <div><dt>Bolsa</dt><dd>{e.bolsa || "Sem bolsa (estágio obrigatório)"}</dd></div>
        {e.auxilio_transporte && <div><dt>Auxílio-transporte</dt><dd>{e.auxilio_transporte}</dd></div>}
      </dl>

      {ativo && (
        <>
          {avisos.map((a) => <p key={a} className="aviso so-tela" role="status">{a}</p>)}
          <ul className="estagio-assinaturas so-tela" aria-label="Quem já assinou o termo">
            <Assinatura nome={aluno} em={e.termo_aluno_em} />
            <Assinatura nome={e.contratante_nome} em={e.termo_empresa_em} />
            <Assinatura nome="Faculdade" em={e.termo_instituicao_em} />
          </ul>
        </>
      )}

      <div className="combinado-acoes so-tela">
        {e.status === "proposto" && !souContratante && (
          <>
            <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => agir("aceitar")}>Confirmo que os dados estão certos</button>
            <button type="button" className="botao botao-contorno" disabled={ocupado} onClick={() => agir("recusar")}>Recusar</button>
          </>
        )}
        {e.status === "proposto" && souContratante && (
          <button type="button" className="botao botao-contorno" disabled={ocupado} onClick={() => agir("cancelar")}>Cancelar o registro</button>
        )}
        {(ativo || e.status === "encerrado") && (
          <button type="button" className="botao botao-contorno" aria-expanded={verTermo} onClick={() => setVerTermo((v) => !v)}>
            {verTermo ? "Esconder o modelo de termo" : "Ver modelo de termo"}
          </button>
        )}
        {ativo && (
          <>
            <button type="button" className="botao botao-contorno" disabled={ocupado} onClick={() => agir(minhaAssinatura ? "desfazer_assinatura" : "assinei")}>
              {minhaAssinatura ? "Desmarcar minha assinatura" : "Marquei: eu assinei o termo"}
            </button>
            <button type="button" className="botao botao-contorno" disabled={ocupado} onClick={() => agir(e.termo_instituicao_em ? "desfazer_faculdade" : "faculdade_assinou")}>
              {e.termo_instituicao_em ? "Desmarcar assinatura da faculdade" : "Marquei: a faculdade assinou"}
            </button>
            {souContratante && (
              <button type="button" className="botao botao-contorno" disabled={ocupado} onClick={() => agir("relatorio")}>Enviei o relatório à faculdade</button>
            )}
            <button type="button" className="botao botao-contorno" disabled={ocupado} onClick={() => agir("encerrar")}>Encerrar o estágio</button>
          </>
        )}
      </div>
      {erro && <p className="erro so-tela" role="alert">{erro}</p>}

      {verTermo && (
        <>
          <button type="button" className="botao botao-primario so-tela" onClick={imprimir}>Imprimir ou salvar em PDF</button>
          <TermoModelo e={e} aluno={aluno} />
        </>
      )}

      {(ativo || e.status === "encerrado") && horas && (
        <section className="estagio-horas so-tela" aria-label="Horas por semana">
          <h3>Horas por semana</h3>
          {pendentes > 0 && <p className="aviso" role="status">{pendentes} semana{pendentes > 1 ? "s" : ""} recente{pendentes > 1 ? "s" : ""} sem anotação.</p>}
          {paraConfirmar > 0 && <p className="aviso" role="status">{paraConfirmar} semana{paraConfirmar > 1 ? "s" : ""} esperando sua confirmação.</p>}
          {ativo && !souContratante && <FormHoras e={e} horas={horas} onMudou={mudouHoras} />}
          {!horas.length ? (
            <p className="suave">Nenhuma semana anotada ainda.</p>
          ) : (
            <ul className="estagio-horas-lista">
              {horas.map((h) => (
                <LinhaHoras key={h.id} h={h} limite={e.horas_semana} souContratante={souContratante} onMudou={mudouHoras} />
              ))}
            </ul>
          )}
        </section>
      )}
    </article>
  );
}

function Assinatura({ nome, em }: { nome: string; em: string | null }) {
  return (
    <li>
      <strong>{nome}</strong>: {em ? <>marcou que assinou em {formatarData(em.slice(0, 10))}</> : <span className="suave">ainda não marcou</span>}
    </li>
  );
}

function LinhaHoras({ h, limite, souContratante, onMudou }: { h: HorasSemana; limite: number; souContratante: boolean; onMudou: () => void }) {
  const [erro, setErro] = useState("");
  const rodar = async (f: () => Promise<void>) => {
    setErro("");
    try {
      await f();
      onMudou();
    } catch (x) {
      setErro((x as Error).message);
    }
  };
  return (
    <li>
      Semana de {formatarData(h.semana)}: <strong>{h.horas.toLocaleString("pt-BR")} h</strong>
      {h.horas > limite && <span className="erro"> (acima das {limite} h combinadas)</span>}
      {h.nota && <span className="suave"> · {h.nota}</span>}{" "}
      {h.confirmado_em ? <span className="selo-status selo-aceito">Confirmada</span> : <span className="suave">Não confirmada</span>}{" "}
      {souContratante ? (
        <button type="button" className="link-texto" onClick={() => rodar(() => confirmarHoras(h.id, !h.confirmado_em))}>
          {h.confirmado_em ? "Desfazer" : "Confirmar"}
        </button>
      ) : (
        !h.confirmado_em && <button type="button" className="link-texto" onClick={() => rodar(() => apagarHoras(h.id))}>Apagar</button>
      )}
      {erro && <span className="erro" role="alert"> {erro}</span>}
    </li>
  );
}

function FormHoras({ e, horas, onMudou }: { e: Estagio; horas: HorasSemana[]; onMudou: () => void }) {
  const [semana, setSemana] = useState(segundaDaSemana());
  const [h, setH] = useState("");
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  return (
    <form
      className="form form-compacto"
      onSubmit={async (ev) => {
        ev.preventDefault();
        setEnviando(true);
        setErro("");
        try {
          await anotarHoras(e.id, semana, Number(h.replace(",", ".")), nota);
          setH("");
          setNota("");
          onMudou();
        } catch (x) {
          setErro((x as Error).message);
        } finally {
          setEnviando(false);
        }
      }}
    >
      <div className="linha-dupla">
        <label className="campo">
          Semana (começa na segunda)
          <input type="date" value={semana} min={e.inicio} max={segundaDaSemana()} onChange={(x) => setSemana(segundaDaSemana(new Date(x.target.value + "T00:00:00")))} required />
        </label>
        <label className="campo">
          Horas na semana
          <input value={h} onChange={(x) => setH(x.target.value)} required inputMode="decimal" pattern="[0-9]+([,.][0-9])?" placeholder={`Até ${e.horas_semana}`} />
        </label>
      </div>
      <label className="campo">
        Observação (opcional)
        <input value={nota} onChange={(x) => setNota(x.target.value)} maxLength={200} placeholder="Ex.: feriado na quinta" />
      </label>
      {horas.some((x) => x.semana === semana) && <p className="suave">Essa semana já está anotada.</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="submit" className="botao botao-primario" disabled={enviando}>{enviando ? "Salvando…" : "Anotar horas"}</button>
    </form>
  );
}

const BRANCO = "______________________________";

/** Modelo de termo de compromisso. Sem CPF, RG, endereço nem CNPJ: esses espaços ficam em branco para preencher à mão. */
function TermoModelo({ e, aluno }: { e: Estagio; aluno: string }) {
  return (
    <div className="termo-estagio">
      <p className="termo-aviso"><strong>MODELO sem valor jurídico próprio.</strong> Leve estes dados à coordenação de estágios da sua faculdade e use o termo oficial dela.</p>
      <h3>Termo de compromisso de estágio ({e.modalidade === "obrigatorio" ? "obrigatório" : "não obrigatório"})</h3>
      <p>
        <strong>Concedente:</strong> {e.contratante_nome}, CNPJ/CPF {BRANCO}, endereço {BRANCO}.<br />
        <strong>Estagiário(a):</strong> {aluno}, CPF {BRANCO}, RG {BRANCO}.<br />
        <strong>Instituição de ensino:</strong> {e.instituicao}{e.curso ? `, curso de ${e.curso}` : ""}.
      </p>
      <ol>
        <li>O estágio é na área de <strong>{e.area}</strong>, com as seguintes atividades: {e.atividades}</li>
        <li>O supervisor na concedente é <strong>{e.supervisor}</strong>. Na instituição, o orientador é {BRANCO}.</li>
        <li>O período é de <strong>{formatarData(e.inicio)}</strong> a <strong>{formatarData(e.fim)}</strong>, sem passar de 2 anos na mesma concedente.</li>
        <li>A jornada é de <strong>{e.horas_dia} horas por dia e {e.horas_semana} horas por semana</strong>, em horário compatível com as aulas.</li>
        <li>{e.modalidade === "nao_obrigatorio"
          ? <>A bolsa é de <strong>{e.bolsa}</strong> e o auxílio-transporte é de <strong>{e.auxilio_transporte}</strong>.</>
          : <>Bolsa: {e.bolsa || "sem bolsa"}{e.auxilio_transporte ? `; auxílio-transporte: ${e.auxilio_transporte}` : ""}.</>}</li>
        <li>O seguro contra acidentes pessoais é pago por ( ) concedente ( ) instituição. Apólice nº {BRANCO}.</li>
        <li>Quando o estágio durar 1 ano ou mais, o estagiário tem direito a 30 dias de recesso, preferencialmente nas férias escolares.</li>
        <li>A concedente envia à instituição, a cada 6 meses, o relatório de atividades. O estágio não cria vínculo de emprego, nos termos da Lei nº 11.788/2008.</li>
        <li>Qualquer parte pode encerrar o estágio avisando as outras duas por escrito.</li>
      </ol>
      <div className="termo-assinaturas">
        <p>Local e data: {BRANCO}</p>
        <p>{BRANCO}<br />{e.contratante_nome} (concedente)</p>
        <p>{BRANCO}<br />{aluno} (estagiário/a)</p>
        <p>{BRANCO}<br />{e.instituicao} (instituição de ensino)</p>
      </div>
    </div>
  );
}
