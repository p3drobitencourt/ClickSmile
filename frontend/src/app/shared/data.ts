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
