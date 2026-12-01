import Link from "next/link";
import { ImgSegura } from "@/lib/arquivos";
import type { Materia } from "@/lib/repositorio";

/** "30 de novembro de 2026", no fuso do Brasil, para o texto e para o atributo datetime. */
export function dataDaMateria(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
}

export function Assinatura({ m }: { m: Materia }) {
  const data = dataDaMateria(m.publicadaEm);
  return (
    <p className="jornal-assinatura">
      Por {m.autor}{m.autorCurso ? `, ${m.autorCurso}` : ""}
      {data && <> · <time dateTime={m.publicadaEm.slice(0, 10)}>{data}</time></>}
    </p>
  );
}

/** Cartões de matéria da edição. `aberta` já mostra o texto inteiro; o link leva à página da matéria. */
export function Materias({ lista, semTitulo = false, aberta = false }: { lista: Materia[]; semTitulo?: boolean; aberta?: boolean }) {
  if (!lista.length) return null;
  return (
    <section className="jornal-materias" aria-labelledby={semTitulo ? undefined : "j-materias"} aria-label={semTitulo ? "Matérias" : undefined}>
      {!semTitulo && <h2 id="j-materias" className="jornal-secao-titulo">Matérias</h2>}
      {lista.map((m) => (
        <article key={m.id} className="jornal-materia">
          {m.imagem && <ImgSegura className="jornal-materia-imagem" src={m.imagem} alt={m.imagemAlt ?? ""} width={900} height={500} loading="lazy" />}
          <span className="jornal-chapeu">{m.editoria}</span>
          <h3>{m.titulo}</h3>
          <p className="jornal-linha-fina">{m.linhaFina}</p>
          <Assinatura m={m} />
          <details open={aberta}>
            <summary>Ler a matéria<span className="visualmente-oculto">: {m.titulo}</span></summary>
            {m.texto.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
          </details>
          <Link href={`/jornal/materia/?id=${encodeURIComponent(m.id)}`} className="link-mao">abrir a página da matéria →</Link>
        </article>
      ))}
    </section>
  );
}
