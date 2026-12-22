-- V23: guarda quando cada mensagem do chat foi lida, para mostrar "não lidas" e "Lida".
--
-- Coluna nova e opcional: nenhum dado existente é alterado, RLS e permissões continuam iguais.
-- Rollback: DROP INDEX idx_mensagem_nao_lida; ALTER TABLE mensagem DROP COLUMN lida_em;

ALTER TABLE public.mensagem ADD COLUMN IF NOT EXISTS lida_em TIMESTAMP WITH TIME ZONE;

CREATE INDEX IF NOT EXISTS idx_mensagem_nao_lida
    ON public.mensagem (recipient_id, room_id) WHERE lida_em IS NULL;
