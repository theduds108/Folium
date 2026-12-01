"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useConta } from "@/lib/conta";
import {
  minhasPreferenciasAlertas,
  salvarPreferenciasAlertas,
  type ExigenciaAlerta,
  type FrequenciaAlerta,
  type PreferenciasAlertas,
} from "@/lib/alertas";

// O semanal vem em segundo e marcado como recomendado: é o que menos enche a caixa de e-mail.
const FREQUENCIAS: { v: FrequenciaAlerta; rotulo: string; dica?: string }[] = [
  { v: "desligado", rotulo: "Desligado" },
  { v: "semanal", rotulo: "Toda semana", dica: "recomendado" },
  { v: "diario", rotulo: "Todo dia" },
];

const EXIGENCIAS: { v: ExigenciaAlerta; rotulo: string }[] = [
  { v: "combina", rotulo: "Que combinam" },
  { v: "combina_muito", rotulo: "Só as que combinam muito" },
];

/**
 * Escolha dos alertas por e-mail. Aluno recebe vagas novas que combinam com o portfólio;
 * contratante aprovado recebe talentos que combinam com as vagas dele. Tudo começa desligado.
 * Com compacto, mostra só o resumo e leva para /alertas.
 */
export function CartaoAlertas({ compacto = false }: { compacto?: boolean }) {
  const { conta } = useConta();
  const [prefs, setPrefs] = useState<PreferenciasAlertas | null>(null);
  const [semSql, setSemSql] = useState(false);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo">("");
  const [erro, setErro] = useState("");
  const id = conta?.id;
  const tipo = conta?.tipo;

  useEffect(() => {
    if (!id) return;
    let ativo = true;
    minhasPreferenciasAlertas()
      .then((p) => {
        if (!ativo) return;
        if (p) setPrefs(p);
        else setSemSql(true);
      })
      .catch(() => ativo && setSemSql(true));
    return () => { ativo = false; };
  }, [id]);

  if (!id || (tipo !== "colaborador" && tipo !== "contratante")) return null;
  const aluna = tipo === "colaborador";
  const o_que = aluna
    ? "vagas novas do mural que combinam com o seu portfólio"
    : "alunos que combinam com as vagas que você publicou";

  async function mudar(frequencia: FrequenciaAlerta, exigencia: ExigenciaAlerta) {
    const antes = prefs;
    setEstado("salvando");
    setErro("");
    // A escolha aparece na hora; se não gravar, volta ao que estava.
    setPrefs((p) => (p ? { ...p, frequencia, exigencia } : p));
    try {
      setPrefs(await salvarPreferenciasAlertas(frequencia, exigencia));
      setEstado("salvo");
    } catch (e) {
      setPrefs(antes);
      setEstado("");
      setErro(e instanceof Error ? e.message : "Não consegui salvar. Tente de novo.");
    }
  }

  if (compacto) {
    if (semSql || !prefs) return null;
    return (
      <aside className="cartao cartao-alertas cartao-alertas-resumo" aria-labelledby="alertas-resumo">
        <strong id="alertas-resumo">Alertas por e-mail</strong>
        <p className="suave">
          {prefs.frequencia === "desligado"
            ? `Receba ${o_que}.`
            : `Ligado: ${prefs.frequencia === "diario" ? "uma vez por dia" : "uma vez por semana"}.`}
        </p>
        <Link href="/alertas" className="link-mao">{prefs.frequencia === "desligado" ? "Escolher meus alertas →" : "Mudar ou desligar →"}</Link>
      </aside>
    );
  }

  if (semSql)
    return (
      <section className="cartao cartao-alertas">
        <p className="suave" style={{ margin: 0 }}>Os alertas por e-mail ainda não foram ligados no banco. Avise a equipe do Fólium.</p>
      </section>
    );
  if (!prefs) return <section className="cartao cartao-alertas"><p className="suave" style={{ margin: 0 }}>Carregando…</p></section>;

  const ligado = prefs.frequencia !== "desligado";
  const diario = prefs.frequencia === "diario";
  return (
    <section className="cartao cartao-alertas" aria-labelledby="alertas-titulo">
      <h2 id="alertas-titulo" className="h-pequeno">Alertas por e-mail</h2>
      <p className="suave">
        Você recebe {o_que}, só quando houver algo novo. Se nada combinar, nada é enviado.
        {!aluna && " O e-mail mostra o curso e a vaga, sem nome nem contato do aluno."}
      </p>

      <fieldset className="alertas-grupo">
        <legend>Com que frequência?</legend>
        <div className="opcoes">
          {FREQUENCIAS.map((f) => (
            <label key={f.v} className="opcao">
              <input type="radio" name="alerta-frequencia" checked={prefs.frequencia === f.v} onChange={() => mudar(f.v, prefs.exigencia)} />
              <span>{f.rotulo}{f.dica && <small className="alertas-dica"> · {f.dica}</small>}</span>
            </label>
          ))}
        </div>
        {diario && <p className="ajuda">No máximo 3 e-mails por semana, mesmo no modo diário.</p>}
      </fieldset>

      {ligado && (
        <fieldset className="alertas-grupo">
          <legend>{aluna ? "Quais vagas?" : "Quais talentos?"}</legend>
          <div className="opcoes">
            {EXIGENCIAS.map((x) => (
              <label key={x.v} className="opcao">
                <input type="radio" name="alerta-exigencia" checked={prefs.exigencia === x.v} onChange={() => mudar(prefs.frequencia, x.v)} />
                {x.rotulo}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <p className="ajuda" role="status" aria-live="polite">
        {estado === "salvando" ? "Salvando…" : estado === "salvo" ? (ligado ? "Salvo. Você pode desligar quando quiser." : "Alertas desligados.") : "Sua escolha é salva ao tocar. Todo e-mail tem o link “Parar de receber”."}
        {ligado && !prefs.servicoLigado && " Os e-mails começam quando a equipe ativar o envio."}
      </p>
      {!aluna && !conta?.aprovada && (
        <p className="ajuda">Os alertas de talentos começam depois que a equipe aprovar o seu cadastro.</p>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <p className="ajuda">
        Quem não entra no Fólium há 60 dias fica sem alertas até voltar.{" "}
        <Link href="/privacidade" className="link-denuncia">Privacidade</Link>
      </p>
    </section>
  );
}
