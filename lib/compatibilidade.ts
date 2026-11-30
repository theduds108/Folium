import { SERVICOS_POR_AREA } from "./data";
import type { Oportunidade } from "./conteudo";

/**
 * Compatibilidade entre o perfil do aluno e uma vaga.
 *
 * A conta é simples e aparece para o aluno ("por que combina"), sem caixa-preta:
 *   +40  a vaga pede um serviço que você marcou no portfólio
 *   +20  o serviço da vaga é da área do seu curso
 *   +10  cada habilidade sua citada no título ou na descrição (até +30)
 *   +10  é o tipo de vaga que você procura (Freela, Projeto, Estágio)
 *   +5   a vaga é na sua cidade (as da região continuam aparecendo)
 * O total vai até 100. Tudo roda no navegador, só com o que o próprio aluno preencheu
 * e com as vagas que ele já pode ver no mural: nenhum dado novo sai do banco.
 */

export type PerfilParaVagas = {
  curso: string;
  servicos: string[];
  habilidades: string[];
  tiposVaga: string[];
  cidade: string;
};

export type Compatibilidade = {
  pontos: number;
  nivel: "alta" | "media" | "baixa" | "nenhuma";
  rotulo: string;
  motivos: string[];
};

type Area = (typeof SERVICOS_POR_AREA)[number]["area"];

/** Áreas de serviço que costumam ser do dia a dia de cada curso. Curso fora da lista não soma por área. */
const AREAS_POR_CURSO: Record<string, Area[]> = {
  "Administração": ["Negócios", "Comunicação e marketing"],
  "Análise e Desenvolvimento de Sistemas": ["Tecnologia"],
  "Arquitetura e Urbanismo": ["Arquitetura e engenharia", "Design e artes"],
  "Artes Visuais": ["Design e artes", "Foto, vídeo e áudio", "Educação"],
  "Ciência da Computação": ["Tecnologia"],
  "Ciências Contábeis": ["Negócios"],
  "Ciências Econômicas": ["Negócios"],
  "Cinema e Audiovisual": ["Foto, vídeo e áudio", "Comunicação e marketing"],
  "Design": ["Design e artes", "Foto, vídeo e áudio"],
  "Design de Interiores": ["Arquitetura e engenharia", "Design e artes"],
  "Design de Moda": ["Design e artes"],
  "Design Gráfico": ["Design e artes", "Foto, vídeo e áudio"],
  "Engenharia Civil": ["Arquitetura e engenharia"],
  "Engenharia de Computação": ["Tecnologia"],
  "Engenharia de Produção": ["Arquitetura e engenharia", "Negócios"],
  "Engenharia de Software": ["Tecnologia"],
  "Engenharia Elétrica": ["Arquitetura e engenharia", "Tecnologia"],
  "Engenharia Mecânica": ["Arquitetura e engenharia"],
  "Engenharia Química": ["Arquitetura e engenharia"],
  "Fotografia": ["Foto, vídeo e áudio", "Design e artes"],
  "Gestão Comercial": ["Negócios", "Comunicação e marketing"],
  "Gestão de Recursos Humanos": ["Negócios"],
  "Gestão Financeira": ["Negócios"],
  "Jogos Digitais": ["Tecnologia", "Design e artes"],
  "Jornalismo": ["Comunicação e marketing", "Foto, vídeo e áudio"],
  "Letras": ["Comunicação e marketing", "Educação"],
  "Marketing": ["Comunicação e marketing", "Negócios"],
  "Matemática": ["Educação", "Tecnologia"],
  "Música": ["Foto, vídeo e áudio", "Educação"],
  "Pedagogia": ["Educação"],
  "Publicidade e Propaganda": ["Comunicação e marketing", "Design e artes", "Foto, vídeo e áudio"],
  "Radialismo": ["Foto, vídeo e áudio", "Comunicação e marketing"],
  "Relações Internacionais": ["Comunicação e marketing", "Negócios"],
  "Relações Públicas": ["Comunicação e marketing"],
  "Sistemas de Informação": ["Tecnologia"],
};

const AREA_DO_SERVICO = new Map<string, Area>(
  SERVICOS_POR_AREA.flatMap((a) => a.servicos.map((s) => [s as string, a.area] as const)),
);

/** Minúsculas e sem acento, para "edição" achar "Edicao". */
function normalizar(t: string) {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Habilidade aparece como palavra inteira (evita "R" casar com qualquer texto). */
function cita(texto: string, habilidade: string) {
  const h = normalizar(habilidade).trim();
  if (h.length < 2) return false;
  const escapada = h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escapada}($|[^a-z0-9])`).test(texto);
}

function primeiraParte(cidade: string) {
  return normalizar(cidade.split(/[,/-]/)[0] ?? "").trim();
}

export function compatibilidade(perfil: PerfilParaVagas, vaga: Oportunidade): Compatibilidade {
  let pontos = 0;
  const motivos: string[] = [];

  if (perfil.servicos.includes(vaga.servico)) {
    pontos += 40;
    motivos.push(`Você oferece ${vaga.servico}`);
  }

  const area = AREA_DO_SERVICO.get(vaga.servico);
  if (area && (AREAS_POR_CURSO[perfil.curso] ?? []).includes(area)) {
    pontos += 20;
    motivos.push(`É da área do seu curso (${perfil.curso})`);
  }

  const texto = normalizar(`${vaga.titulo} ${vaga.descricao}`);
  const citadas = Array.from(new Set(perfil.habilidades.map((h) => h.trim()).filter(Boolean)))
    .filter((h) => cita(texto, h))
    .slice(0, 3);
  if (citadas.length) {
    pontos += citadas.length * 10;
    motivos.push(`Cita ${citadas.length === 1 ? "sua habilidade" : "suas habilidades"}: ${citadas.join(", ")}`);
  }

  if (perfil.tiposVaga.includes(vaga.tipo)) {
    pontos += 10;
    motivos.push(`Você procura ${vaga.tipo.toLowerCase()}`);
  }

  const minha = primeiraParte(perfil.cidade);
  if (minha && minha === primeiraParte(vaga.cidade)) {
    pontos += 5;
    motivos.push(`Na sua cidade (${vaga.cidade.split(",")[0]})`);
  }

  pontos = Math.min(100, pontos);
  const nivel = pontos >= 60 ? "alta" : pontos >= 30 ? "media" : pontos > 0 ? "baixa" : "nenhuma";
  const rotulo = { alta: "Combina muito", media: "Combina", baixa: "Pode combinar", nenhuma: "Fora do seu perfil" }[nivel];
  return { pontos, nivel, rotulo, motivos };
}

/** Vagas da mais para a menos compatível. Empate: destaque primeiro, depois a ordem original (mais recente). */
export function ordenarPorCompatibilidade<T extends Oportunidade>(perfil: PerfilParaVagas, vagas: T[]) {
  return vagas
    .map((vaga, i) => ({ vaga, i, compat: compatibilidade(perfil, vaga) }))
    .sort((a, b) => b.compat.pontos - a.compat.pontos || Number(!!b.vaga.destaque) - Number(!!a.vaga.destaque) || a.i - b.i);
}

/** O perfil tem o mínimo para recomendar alguma coisa? */
export function perfilTemDados(p: PerfilParaVagas | null | undefined): p is PerfilParaVagas {
  return !!p && (p.servicos.length > 0 || !!p.curso.trim() || p.habilidades.length > 0 || p.tiposVaga.length > 0);
}
