// Copia para o SQL dos alertas de vagas as duas tabelas da conta de compatibilidade
// (serviço → área e curso → áreas), para o e-mail usar exatamente a mesma regra do site.
//
//   node scripts/gerar-sql-compatibilidade.mjs            reescreve o trecho gerado no SQL
//   node scripts/gerar-sql-compatibilidade.mjs --conferir só confere (sai com erro se estiver desatualizado)
//
// Rode sempre que mudar SERVICOS_POR_AREA (lib/data.ts) ou AREAS_POR_CURSO (lib/compatibilidade.ts)
// e mande o SQL de novo para o banco.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const SQL = join(raiz, "supabase/migrations/20261130210000_alertas_vagas.sql");
const INICIO = "-- <gerado por scripts/gerar-sql-compatibilidade.mjs>";
const FIM = "-- </gerado>";

function literal(arquivo, inicio, fimRegex) {
  const texto = readFileSync(join(raiz, arquivo), "utf8");
  const i = texto.indexOf(inicio);
  if (i < 0) throw new Error(`Não achei "${inicio}" em ${arquivo}`);
  const resto = texto.slice(i + inicio.length);
  const m = fimRegex.exec(resto);
  if (!m) throw new Error(`Não achei o fim de "${inicio}" em ${arquivo}`);
  return new Function(`return ${resto.slice(0, m.index + 1)}`)();
}

const servicosPorArea = literal("lib/data.ts", "export const SERVICOS_POR_AREA =", /\]\s*as const;/);
const areasPorCurso = literal("lib/compatibilidade.ts", "const AREAS_POR_CURSO: Record<string, Area[]> =", /\};/);

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const linhasServico = servicosPorArea.flatMap((a) => a.servicos.map((s) => `    when ${q(s)} then ${q(a.area)}`));
const linhasCurso = Object.entries(areasPorCurso).map(
  ([curso, areas]) => `    when ${q(curso)} then array[${areas.map(q).join(", ")}]`,
);

const gerado = `${INICIO}
create or replace function public.alertas_area_do_servico(p_servico text)
returns text language sql immutable set search_path = public as $$
  select case p_servico
${linhasServico.join("\n")}
  end;
$$;

create or replace function public.alertas_areas_do_curso(p_curso text)
returns text[] language sql immutable set search_path = public as $$
  select coalesce(case p_curso
${linhasCurso.join("\n")}
  end, '{}'::text[]);
$$;
${FIM}`;

const atual = readFileSync(SQL, "utf8");
const a = atual.indexOf(INICIO);
const b = atual.indexOf(FIM);
if (a < 0 || b < 0) throw new Error("Marcadores do trecho gerado não encontrados no SQL");
const novo = atual.slice(0, a) + gerado + atual.slice(b + FIM.length);

if (process.argv.includes("--conferir")) {
  if (novo !== atual) {
    console.error("FAIL SQL dos alertas desatualizado: rode node scripts/gerar-sql-compatibilidade.mjs");
    process.exit(1);
  }
  console.log("PASS SQL dos alertas usa as mesmas áreas do site");
} else {
  writeFileSync(SQL, novo);
  console.log(novo === atual ? "SQL já estava em dia" : "SQL atualizado");
}
