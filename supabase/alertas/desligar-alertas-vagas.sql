-- Fólium: DESLIGA o envio dos alertas de vagas (para a qualquer momento, sem apagar as escolhas das pessoas).
-- Rode no SQL Editor do Supabase, sem texto selecionado.

select cron.unschedule(jobname) from cron.job where jobname in ('folium-alertas-diario', 'folium-alertas-semanal');

-- Se quiser travar também o envio manual: em Project Settings > Vault, troque o segredo alertas_ligado de "sim" para "nao".
