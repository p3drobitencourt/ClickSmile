/** Data local no formato AAAA-MM-DD. toISOString() usa UTC e vira o dia seguinte depois das 21h no Brasil. */
export function dataLocal(data = new Date()): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mes}-${dia}`;
}

const ROTULOS: Record<string, string> = {
  CONFIRMADO: 'Confirmada',
  AGENDADO: 'Agendada',
  PENDENTE: 'Pendente',
  CANCELADO: 'Cancelada',
  CONCLUIDO: 'Realizada',
  NAO_COMPARECEU: 'Faltou',
  PENDING: 'Aguardando aceite',
  REJECTED: 'Recusada',
  CLOSED: 'Encerrada',
  DENTISTA: 'Dentista',
  PACIENTE: 'Paciente',
  RECEPCAO: 'Recepção',
  TENANT_ADMIN: 'Administração',
};

export function rotulo(codigo?: string | null): string {
  return codigo ? ROTULOS[codigo] ?? codigo : '';
}

/** Texto da situação de uma consulta. Confirmada cujo horário passou conta como realizada até alguém registrar a falta. */
export function situacaoConsulta(status: string | undefined, inicioAt: string): string {
  return status === 'CONFIRMADO' && new Date(inicioAt).getTime() <= Date.now() ? 'Realizada' : rotulo(status);
}

/** Hoje, Ontem ou a data, para separar mensagens por dia. */
export function diaRelativo(iso: string, agora = new Date()): string {
  const dia = dataLocal(new Date(iso));
  const ontem = new Date(agora);
  ontem.setDate(ontem.getDate() - 1);
  if (dia === dataLocal(agora)) return 'Hoje';
  if (dia === dataLocal(ontem)) return 'Ontem';
  return new Date(iso).toLocaleDateString('pt-BR');
}

/** Hora quando é de hoje; senão, o dia. */
export function quandoCurto(iso?: string | null): string {
  if (!iso) return '';
  const dia = diaRelativo(iso);
  return dia === 'Hoje' ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : dia;
}
