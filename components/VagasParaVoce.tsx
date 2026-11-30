"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { OPORTUNIDADES, type Oportunidade } from "@/lib/conteudo";
import { MOSTRAR_EXEMPLOS } from "@/lib/config";
import { bancoLigado } from "@/lib/supabase";
import { listarOportunidadesReais } from "@/lib/repositorio";
import { ordenarPorCompatibilidade, perfilTemDados, type Compatibilidade, type PerfilParaVagas } from "@/lib/compatibilidade";

/** Selo com o nível e a nota (0 a 100) da vaga para o perfil do aluno. */
export function SeloCompatibilidade({ compat }: { compat: Compatibilidade }) {
  return (
    <span className={`compat compat-${compat.nivel}`}>
      {compat.rotulo} <strong>{compat.pontos}%</strong>
    </span>
  );
}

/** Lista curta do "por que combina", sempre visível: a conta não é segredo. */
export function MotivosCompatibilidade({ compat, max }: { compat: Compatibilidade; max?: number }) {
  if (!compat.motivos.length) return null;
  return (
    <ul className="compat-motivos" aria-label="Por que combina com você">
      {compat.motivos.slice(0, max).map((m) => <li key={m}>{m}</li>)}
    </ul>
  );
}

/** Mesmas vagas que o aluno vê no mural (reais e, se ligados, os exemplos). */
export function useVagasDoMural() {
  const [reais, setReais] = useState<Oportunidade[] | null>(bancoLigado ? null : []);
  useEffect(() => {
    if (!bancoLigado) return;
    let ativo = true;
    listarOportunidadesReais()
      .then((r) => ativo && setReais(r))
      .catch(() => ativo && setReais([]));
    return () => {
      ativo = false;
    };
  }, []);
  if (reais === null) return null;
  return MOSTRAR_EXEMPLOS || !bancoLigado ? [...reais, ...OPORTUNIDADES] : reais;
}

/**
 * Cartão "Vagas para você" no painel do aluno: as 3 vagas que mais combinam com o curso,
 * os serviços, as habilidades e os tipos de vaga do perfil. Atualiza enquanto o aluno preenche.
 */
export function VagasParaVoce({ perfil }: { perfil: PerfilParaVagas }) {
  const vagas = useVagasDoMural();
  const temDados = perfilTemDados(perfil);
  const melhores = vagas && temDados ? ordenarPorCompatibilidade(perfil, vagas).filter((x) => x.compat.pontos >= 30).slice(0, 3) : [];

  return (
    <section className="cartao vagas-para-voce" aria-labelledby="vagas-para-voce-titulo">
      <strong id="vagas-para-voce-titulo">Vagas para você</strong>
      {!temDados ? (
        <p className="suave">Marque seus serviços e habilidades e escolha seu curso: as vagas que mais combinam aparecem aqui.</p>
      ) : vagas === null ? (
        <p className="suave" aria-live="polite">Procurando vagas que combinam com você…</p>
      ) : melhores.length === 0 ? (
        <p className="suave">
          Nenhuma vaga aberta combina com o seu perfil agora. Quanto mais serviços e habilidades você marcar, mais vagas aparecem.
        </p>
      ) : (
        <ol className="vagas-para-voce-lista">
          {melhores.map(({ vaga, compat }) => (
            <li key={vaga.id}>
              <div className="vagas-para-voce-topo">
                <span className="vagas-para-voce-tipo">{vaga.tipo}</span>
                <SeloCompatibilidade compat={compat} />
              </div>
              <span className="vagas-para-voce-titulo">{vaga.titulo}</span>
              <span className="suave vagas-para-voce-empresa">{vaga.empresa} · {vaga.cidade}</span>
              <MotivosCompatibilidade compat={compat} max={2} />
            </li>
          ))}
        </ol>
      )}
      <p className="ajuda" style={{ margin: 0 }}>
        A nota soma pontos por serviço que você oferece, área do seu curso, habilidades citadas na vaga, tipo de vaga e cidade.
      </p>
      <Link href="/oportunidades/?ordem=compatibilidade" className="estatisticas-novas">
        Ver todas por compatibilidade →
      </Link>
    </section>
  );
}
