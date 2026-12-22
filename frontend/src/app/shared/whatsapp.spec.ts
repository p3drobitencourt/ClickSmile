import { linkWhatsapp } from './whatsapp';

describe('linkWhatsapp', () => {
  it('aceita os formatos comuns de telefone brasileiro', () => {
    for (const t of ['(11) 98888-7777', '11988887777', '+55 11 98888-7777', '011 98888-7777']) {
      expect(linkWhatsapp(t)).toBe('https://wa.me/5511988887777');
    }
    expect(linkWhatsapp('(55) 3222-1111')).toBe('https://wa.me/555532221111');
  });

  it('codifica o texto e recusa número incompleto', () => {
    expect(linkWhatsapp('11988887777', 'Olá & até já')).toBe('https://wa.me/5511988887777?text=Ol%C3%A1%20%26%20at%C3%A9%20j%C3%A1');
    for (const t of [null, undefined, '', '98888-7777', '123']) {
      expect(linkWhatsapp(t)).toBe('');
    }
  });
});
