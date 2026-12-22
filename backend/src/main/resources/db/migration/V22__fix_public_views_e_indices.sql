-- V22: Corrige as views de descoberta pública e adiciona índice de agenda.
--
-- 1. vw_agendamento_publico passa a expor fim_at, para calcular conflitos com a duração real.
-- 2. vw_dentista_publico deixa de exigir latitude/longitude (dentista sem endereço também aparece na
--    lista, apenas não aparece no mapa), oculta usuários bloqueados/clínicas inativas e expõe o nome
--    da clínica.
-- 3. Índice para as consultas por dentista + período.
--
-- Somente CREATE OR REPLACE / CREATE INDEX: nenhum dado é alterado e RLS/policies não mudam.
-- Rollback: recriar as views da V12/V13 (exige DROP VIEW, pois as colunas novas ficam no final)
-- e DROP INDEX idx_agendamento_dentista_inicio.

CREATE OR REPLACE VIEW public.vw_agendamento_publico AS
SELECT
    ag.id,
    ag.dentista_usuario_id,
    ag.tenant_id,
    ag.inicio_at,
    ag.status,
    ag.fim_at
FROM public.agendamento ag
WHERE ag.status != 'CANCELADO' AND ag.status != 'REJEITADO';

CREATE OR REPLACE VIEW public.vw_dentista_publico AS
SELECT
    d.id AS dentista_id,
    u.nome,
    u.email,
    d.cro,
    d.especialidade,
    tc.latitude,
    tc.longitude,
    u.tenant_id,
    tc.nome_fantasia AS clinica_nome
FROM public.dentista d
JOIN public.usuario u ON d.id = u.id
JOIN public.tenant_clinica tc ON u.tenant_id = tc.id
WHERE u.perfil = 'DENTISTA'
  AND u.status = 'ACTIVE'
  AND tc.status = 'ACTIVE';

GRANT SELECT ON public.vw_dentista_publico TO clicksmile_app;
GRANT SELECT ON public.vw_agendamento_publico TO clicksmile_app;

CREATE INDEX IF NOT EXISTS idx_agendamento_dentista_inicio
    ON public.agendamento (dentista_usuario_id, inicio_at);
