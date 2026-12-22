/** Link do WhatsApp para um telefone brasileiro digitado de qualquer jeito. Vazio quando o número não serve. */
export function linkWhatsapp(telefone: string | null | undefined, texto = ''): string {
  let numero = (telefone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (numero.length === 10 || numero.length === 11) {
    numero = '55' + numero;
  }
  if (!/^55[1-9]\d{9,10}$/.test(numero)) {
    return '';
  }
  return `https://wa.me/${numero}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;
}
