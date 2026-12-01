-- Fólium: LIGA o envio dos alertas de vagas por e-mail (agenda diária e semanal).
-- Só rode DEPOIS de cadastrar os segredos no Vault (passo a passo em SUPABASE.md, "Alertas de vagas por e-mail")
-- e de conferir a prévia com:  select public.enviar_alertas_vagas('diario');   (sem segredos, só conta quantos sairiam)
--
-- Horário: 12h UTC = 9h em Brasília. Diário: todo dia. Semanal: segundas-feiras.
-- Pode rodar mais de uma vez sem problema. Rode no SQL Editor do Supabase, sem texto selecionado.

create extension if not exists pg_cron;

select cron.unschedule(jobname) from cron.job where jobname in ('folium-alertas-diario', 'folium-alertas-semanal');

select cron.schedule('folium-alertas-diario',  '0 12 * * *', $$select public.enviar_alertas_vagas('diario')$$);
select cron.schedule('folium-alertas-semanal', '0 12 * * 1', $$select public.enviar_alertas_vagas('semanal')$$);

-- Para conferir:  select jobname, schedule from cron.job where jobname like 'folium-alertas%';
