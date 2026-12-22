import { situacaoConsulta } from './data';

describe('situacaoConsulta', () => {
  const ontem = new Date(Date.now() - 86400000).toISOString();
  const amanha = new Date(Date.now() + 86400000).toISOString();

  it('trata a confirmada que já passou como realizada, sem esconder falta ou cancelamento', () => {
    expect(situacaoConsulta('CONFIRMADO', amanha)).toBe('Confirmada');
    expect(situacaoConsulta('CONFIRMADO', ontem)).toBe('Realizada');
    expect(situacaoConsulta('NAO_COMPARECEU', ontem)).toBe('Faltou');
    expect(situacaoConsulta('CANCELADO', ontem)).toBe('Cancelada');
  });
});
