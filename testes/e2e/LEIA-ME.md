# Testes de ponta a ponta

Abrem o Fólium num navegador de verdade (Chromium), em tela de celular (390×844) e de computador (1366×800),
e conferem os fluxos que mais quebram: login, sessão salva, sair, primeiro acesso, criar senha,
recuperação, tour, menu, editor de portfólio, vagas e o que acontece quando a internet falha.

Não usam o Supabase de verdade: `supabase-simulado.js` responde como o Supabase (login, tabelas, funções),
guardando tudo na memória. Nenhum aluno, e-mail ou dado real é tocado.

## Rodar

```bash
npm i -D playwright && npx playwright install chromium   # só na primeira vez
bash testes/e2e/rodar.sh
```

Cada linha sai como `PASS` ou `FAIL`. As capturas de tela ficam em `testes/e2e/capturas/` (fora do git).

| Arquivo | O que confere |
| --- | --- |
| 01-login-sessao-logout | usuário/e-mail + senha, senha errada, sessão salva ao recarregar e em outra aba, sair só neste aparelho |
| 02-primeiro-acesso-recuperacao | link do e-mail, criar usuário e senha, senha fraca, tour 1x, "Esqueci a senha" exige senha nova, falha passageira |
| 03-varredura-paginas | 17 páginas × visitante/aluno/contratante × celular/computador: erros de JS, rolagem lateral, link interno em nova aba |
| 04-editor-portfolio | perfil que não carregou não pode ser salvo por cima; salvar mantém os trabalhos |
| 05-falhas-interesse-menu | "Tenho interesse" grava, desfaz e lembra; avisos de falha nas vagas/talentos; trabalhos voltam se a gravação falhar; sair pelo menu |
| 06-modo-demo | site sem banco (modo demonstração) continua funcionando |
| 07-melhorias-11-11 | faixa de preço ao publicar vaga, perfil sem conexão, convite de colegas, termos no cadastro, salvar trabalhos pela função do banco, excluir a conta |
| 08-combinados-convites-equipe | link público sem contatos, PDF, estatísticas, aviso de vaga nova, convite, combinado (propor, aceitar, concluir), avaliações dos dois lados e painel da equipe |
| 09-contratante-em-analise | contratante novo só vê contatos depois que a equipe aprova |
| 11-formacao-collab | ficha Formação (situação, turno, outras formações) salva e aparece no perfil; colegas do trabalho em collab com link na mesma aba |
| 12-collab-colegas | colega marcado recebe convite, aceita com "minha parte" e o trabalho entra no portfólio dele; aceite sobrevive a novas gravações; desmarcar tira |
| 13-vitrine-aberta | vitrine aberta do pitch (DESLIGADA em 01/12/2026: só passa com VITRINE_ABERTA = true em lib/config.ts) |
| 14-link-curto-pdf | link curto /p/endereço (com e sem link público, endereço antigo), PDF com marca, link curto, QR code e nome do arquivo, sem contatos |
| 15-selo-completo | medidor do editor (o que falta leva à ficha certa), selo "Portfólio completo" no perfil, no cartão de Talentos e na prévia; link público só confere o que a pessoa vê |
| 10-seguranca-pessoas | aceite do código de conduta, botão Preciso de ajuda (telefones, pausa, faculdade, contratante não vê), denúncia do contratante, pedido de defesa, decisão e suspensão pela equipe, avaliação por critérios às cegas e resposta |
| 16-pesquisa-satisfacao | pesquisa de satisfação: convite no editor e no painel ("Agora não"), aluna e contratante respondem, autorização do depoimento (travada sem comentário), equipe vê resumo e publica, depoimento na página inicial só com autorização e some quando a autora retira |
| 15-vagas-compativeis | cartão "Vagas para você" no painel, nota e motivos transparentes, atualiza ao preencher, mural ordenado por compatibilidade na mesma aba, contratante não vê |
| 17-jornal-editor | equipe escreve e publica matéria com autoria e prévia grátis, escolhe o talento da semana; conta grátis lê a prévia |
| 18-jornal-edicoes | edições anteriores, página própria da matéria, selo "Nova" no menu e axe (WCAG AA) no Jornal |
| 19-jornal-seletor | seletor de talento/vaga da semana em cartões, com busca, teclado e "Automático" em destaque |
| 21-alertas-vagas | alertas por e-mail começam desligados, aluno e contratante escolhem frequência, "Parar de receber" do e-mail sem login (só com confirmação e código válido) |
| 23-formacao-nao-some | grau e início do curso não somem quando o banco não deixa ler a formação: aviso na ficha, salvar outra ficha não apaga, preencher de novo grava, volta a aparecer depois do SQL |
| 22-estagios | empresa registra estágio (barra mais de 30 h/semana, mais de 2 anos e falta de seguro), aluna aceita, modelo de termo com CPF/RG em branco, assinaturas marcadas, horas por semana com confirmação, relatório e encerramento |
| 20-mensagens | contratante aprovado escreve pelo portfólio, limite de 3 antes da resposta, aluna responde, aviso de mensagem nova, sem contatos na conversa, denúncia com trecho, bloquear/desbloquear, contratante em análise sem botão |
| 24-candidaturas | candidatura com um clique, "Minhas candidaturas", empresa vê candidatos (abrir marca como vista), muda para em processo e encerra com motivo pronto, aluna vê o status e a bolinha no menu, sem rolagem lateral |
| 25-talentos-ordem-estavel | Talentos em ordem estável: mais novos no Fólium primeiro, editar o perfil não muda a posição, quem acabou de entrar vai para o topo |
| 27-aviso-painel-equipe | aviso do painel da equipe (ex.: "Premium liberado.") em faixa de largura total, some sozinho e não acompanha a troca de aba; Mensagens sem conversas em cartão largo; prévia Premium de "Seu portfólio em números" sem texto cortado |
