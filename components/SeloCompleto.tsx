"use client";

import { FolhaMarca } from "@/components/Marca";
import type { FichaCompletude, ItemCompletude } from "@/lib/completude";

/**
 * Selo "Portfólio completo": carimbo editorial com a folha da marca. Aparece no perfil
 * público e no cartão quando o aluno preenche todos os itens de lib/completude.ts.
 */
export function SeloCompleto({ pequeno = false }: { pequeno?: boolean }) {
  return (
    <span
      className={pequeno ? "selo-completo selo-completo-pequeno" : "selo-completo"}
      title="Foto, formação, trabalhos com imagem, experiência, habilidades, contato e links preenchidos"
    >
      <FolhaMarca className="selo-completo-folha" cor="#F6F0E4" nervura="#3D5F2C" />
      Portfólio completo
    </span>
  );
}

/** Medidor do editor: barra, o que falta (cada item leva à ficha certa) e o que já está feito. */
export function MedidorCompletude({
  itens,
  feitos,
  total,
  porcento,
  completo,
  aoIr,
}: {
  itens: ItemCompletude[];
  feitos: number;
  total: number;
  porcento: number;
  completo: boolean;
  aoIr: (ficha: FichaCompletude) => void;
}) {
  const faltam = itens.filter((i) => i.ok === false);
  const prontos = itens.filter((i) => i.ok);
  return (
    <div className={completo ? "cartao medidor medidor-completo" : "cartao medidor"}>
      <div className="medidor-topo">
        <strong>Portfólio {porcento}% completo</strong>
        <span className="suave">{feitos}/{total}</span>
      </div>
      <div className="medidor-barra" role="progressbar" aria-valuenow={porcento} aria-valuemin={0} aria-valuemax={100} aria-label="Portfólio completo">
        <span style={{ width: `${porcento}%` }} />
      </div>

      {completo ? (
        <div className="medidor-selo">
          <SeloCompleto />
          <p className="suave">Tudo preenchido! O selo já aparece no seu portfólio e no seu cartão em Talentos.</p>
        </div>
      ) : (
        <>
          <p className="medidor-chamada">
            Falta{faltam.length === 1 ? "" : "m"} {faltam.length} para ganhar o selo <strong>Portfólio completo</strong>:
          </p>
          <ul className="medidor-lista">
            {faltam.map((f) => (
              <li key={f.id}>
                <button type="button" className="medidor-item" onClick={() => aoIr(f.ficha)}>
                  <span className="medidor-marca" aria-hidden="true" />
                  <span>{f.dica}</span>
                  <span className="medidor-ir" aria-hidden="true">→</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {prontos.length > 0 && (
        <details className="medidor-feitos">
          <summary>Já feito ({prontos.length})</summary>
          <ul className="medidor-lista">
            {prontos.map((f) => (
              <li key={f.id} className="medidor-ok">
                <span className="medidor-marca" aria-hidden="true">✓</span>
                <span>{f.rotulo}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
