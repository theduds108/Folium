-- Fólium: e-mails de alerta com cores próprias para o modo escuro (01/12/2026).
-- Rode no SQL Editor do Supabase, sem texto selecionado. Pode rodar de novo sem problema.
-- Só troca o visual do e-mail: não mexe nas escolhas das pessoas nem liga ou desliga o envio.

create or replace function public.alertas_moldura(p_titulo text, p_intro text, p_cartoes text, p_botao text, p_link text, p_rodape text)
returns text language sql immutable set search_path = public as $$
  select '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>' || p_titulo || '</title>'
    || '<style>:root{color-scheme:light dark;supported-color-schemes:light dark}'
    || '@media (prefers-color-scheme:dark){.bg{background-color:#1c2318!important}.card{background-color:#263020!important;border-color:#4a5a40!important;border-top-color:#c4723d!important}.t{color:#f3ecd9!important}.m{color:#d6cfb9!important}.ac{color:#f0b27f!important}.lk,.rod a{color:#f0b27f!important}.brd{border-color:#4a5a40!important}}'
    || '[data-ogsc] .t{color:#f3ecd9!important}[data-ogsc] .m{color:#d6cfb9!important}[data-ogsc] .ac,[data-ogsc] .lk,[data-ogsc] .rod a{color:#f0b27f!important}[data-ogsb] .bg{background-color:#1c2318!important}[data-ogsb] .card{background-color:#263020!important}'
    || '</style></head>'
    || '<body class="bg" style="margin:0;padding:0;background-color:#f6f0e4;">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f6f0e4" class="bg" style="background-color:#f6f0e4;"><tr><td align="center" style="padding:32px 16px;">'
    || '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">'
    || '<tr><td class="t" style="padding:0 4px 16px 4px;font-family:''Arial Black'',Arial,sans-serif;font-size:22px;letter-spacing:1px;color:#2f3e2a;">F&Oacute;LIUM</td></tr>'
    || '<tr><td class="card" bgcolor="#fffcf6" style="background-color:#fffcf6;border:1px solid #e3d8c4;border-top:5px solid #2f3e2a;border-radius:4px 14px 14px 14px;padding:28px 24px;">'
    || '<p class="ac" style="margin:0 0 8px 0;font-family:Arial,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;color:#94532c;">Alerta do F&oacute;lium</p>'
    || '<h1 class="t" style="margin:0 0 12px 0;font-family:''Arial Black'',Arial,sans-serif;font-size:24px;line-height:1.15;color:#2f3e2a;">' || p_titulo || '</h1>'
    || '<p class="t" style="margin:0 0 20px 0;font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#2f3e2a;">' || p_intro || '</p>'
    || p_cartoes
    || '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;"><tr><td align="center" bgcolor="#a05a31" style="background-color:#a05a31;border-radius:999px;">'
    || '<a href="' || p_link || '" style="display:inline-block;padding:13px 26px;font-family:Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">' || p_botao || '</a></td></tr></table>'
    || '</td></tr>'
    || '<tr><td class="m rod" style="padding:18px 8px 0 8px;font-family:Arial,sans-serif;font-size:12px;line-height:1.55;color:#5f6b58;">' || p_rodape || '</td></tr>'
    || '</table></td></tr></table></body></html>';
$$;

create or replace function public.alertas_cartao(p_topo text, p_titulo text, p_sub text, p_motivos text[], p_link text, p_link_texto text)
returns text language sql immutable set search_path = public as $$
  select '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="brd" style="margin:0 0 14px 0;border:1px solid #e3d8c4;border-radius:10px;"><tr><td class="t" style="padding:14px 16px;font-family:Arial,sans-serif;color:#2f3e2a;">'
    || '<p class="ac" style="margin:0 0 4px 0;font-size:12px;font-weight:bold;color:#94532c;">' || public.alertas_html(p_topo) || '</p>'
    || '<p class="t" style="margin:0 0 2px 0;font-size:16px;font-weight:bold;color:#2f3e2a;">' || public.alertas_html(p_titulo) || '</p>'
    || '<p class="m" style="margin:0 0 8px 0;font-size:13px;color:#5f6b58;">' || public.alertas_html(p_sub) || '</p>'
    || coalesce('<ul class="t" style="margin:0 0 8px 0;padding-left:18px;font-size:13px;line-height:1.5;color:#2f3e2a;">'
       || (select string_agg('<li class="t" style="color:#2f3e2a;">' || public.alertas_html(x) || '</li>', '') from unnest(p_motivos) x) || '</ul>', '')
    || '<a class="lk" href="' || p_link || '" style="font-size:13px;font-weight:bold;color:#a05a31;">' || p_link_texto || '</a>'
    || '</td></tr></table>';
$$;

