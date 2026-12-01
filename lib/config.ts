/**
 * Domínio do e-mail institucional aceito no cadastro.
 * Os alunos usam nome.RA@alunos.unisagrado.edu.br; o subdomínio "alunos." é aceito
 * porque emailInstitucional() (e a função eh_aluno_institucional() no banco) liberam
 * qualquer subdomínio de unisagrado.edu.br.
 */
export const DOMINIOS_INSTITUCIONAIS = ["unisagrado.edu.br"];

export function emailInstitucional(email: string) {
  const dominio = email.trim().toLowerCase().split("@")[1] ?? "";
  return DOMINIOS_INSTITUCIONAIS.some((d) => dominio === d || dominio.endsWith(`.${d}`));
}

/**
 * Mostra as vagas de exemplo e os comentários de exemplo (depoimentos da página inicial
 * e avaliações nos perfis) junto com o conteúdo real.
 * Desligado: o site só mostra vagas e comentários de verdade. Para trazê-los de volta
 * (ex.: numa apresentação), troque para true.
 * Sem banco ligado (rodando local sem .env.local), as vagas de exemplo aparecem de qualquer jeito.
 */
export const MOSTRAR_EXEMPLOS = false;

/**
 * Por enquanto o contratante do plano grátis publica quantas vagas quiser (sem o limite de 1 por mês).
 * Para voltar ao limite, troque para false e rode de novo a parte do limite no banco
 * (veja supabase/migrations/20261106000000_feedback_vagas_liberadas.sql).
 */
export const VAGAS_LIBERADAS = true;

/** Tamanho mínimo da senha da conta (o Supabase exige pelo menos 6). */
export const SENHA_MINIMA = 8;

/**
 * Mostra os alunos fictícios (Ana Ribeiro, Bruno Matsuda…) junto com os perfis reais.
 * Desligado: a vitrine só mostra quem se cadastrou de verdade. Para trazê-los de volta, troque para true.
 * Sem banco ligado (rodando local sem .env.local), os exemplos aparecem de qualquer jeito.
 */
export const MOSTRAR_ALUNOS_EXEMPLO = false;

/**
 * Vitrine aberta (temporária, pedida para o pitch de 27/11/2026): quem não tem conta vê a busca de
 * talentos e os portfólios publicados, sem nenhum contato. O banco também precisa estar com a vitrine
 * ligada (supabase/migrations/20261127120000_vitrine_aberta.sql); fechar no banco já basta para
 * esconder tudo. Para voltar ao normal no site, troque para false.
 */
export const VITRINE_ABERTA = false;
