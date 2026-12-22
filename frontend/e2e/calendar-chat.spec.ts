import { test, expect, APIRequestContext, Browser } from '@playwright/test';

const API = 'http://127.0.0.1:8080';
const senha = 'password123';
const digitos = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');

async function cadastrar(request: APIRequestContext, data: Record<string, unknown>) {
  const res = await request.post(`${API}/api/auth/register`, { data: { senha, telefone: '11999999999', ...data } });
  expect(res.ok(), await res.text()).toBeTruthy();
  const headers = { Authorization: `Bearer ${(await res.json()).accessToken}` };
  const me = await (await request.get(`${API}/api/usuarios/me`, { headers })).json();
  return { headers, id: me.id as string, tenantId: me.tenantId as string, email: data['email'] as string };
}

async function entrar(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/login');
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', senha);
  await page.getByRole('button', { name: 'Entrar' }).click();
  return page;
}

test('paciente agenda, dentista aceita a conversa e os dois trocam mensagens', async ({ browser, request }) => {
  test.setTimeout(60_000);
  const id = `${Date.now()}${digitos(3)}`;
  const nomeDentista = `Dentista ${id}`;
  const nomePaciente = `Paciente ${id}`;

  const dentista = await cadastrar(request, {
    perfil: 'DENTISTA', nome: nomeDentista, email: `d${id}@teste.com`, cro: `CRO-${digitos(8)}`,
    especialidade: 'Ortodontia', nomeClinica: `Clinica ${id}`, cnpj: digitos(14),
  });
  const agenda = await request.put(`${API}/api/agendas`, {
    headers: dentista.headers,
    data: {
      dentistaId: dentista.id, timezone: 'America/Sao_Paulo', slotDurationMin: 30, horaInicioPadrao: '08:00', horaFimPadrao: '18:00',
      regras: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'].map((diaSemana) => ({ diaSemana, ativo: true, inicio: '08:00', fim: '18:00' })),
    },
  });
  expect(agenda.ok(), await agenda.text()).toBeTruthy();
  const paciente = await cadastrar(request, { perfil: 'PACIENTE', nome: nomePaciente, email: `p${id}@teste.com`, tenantId: dentista.tenantId });

  const telaPaciente = await entrar(browser, paciente.email);
  await telaPaciente.waitForURL('**/paciente/dashboard');
  await telaPaciente.getByRole('navigation').getByRole('link', { name: 'Buscar Dentistas' }).click();
  await telaPaciente.getByPlaceholder('Dr. João...').fill(nomeDentista);
  await telaPaciente.getByRole('button', { name: 'Ver Detalhes' }).click();
  await telaPaciente.getByRole('dialog').locator('button[aria-pressed]').first().click();
  await telaPaciente.getByRole('button', { name: 'Confirmar consulta' }).click();
  await telaPaciente.waitForURL('**/paciente/consultas');
  await expect(telaPaciente.getByText('Confirmada')).toBeVisible();

  const telaDentista = await entrar(browser, dentista.email);
  await telaDentista.waitForURL('**/dentista/agenda');

  await telaPaciente.getByRole('button', { name: 'Abrir chat' }).click();
  await telaPaciente.getByPlaceholder('Digite sua mensagem...').fill('Olá, gostaria de tirar uma dúvida.');
  await telaPaciente.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(telaPaciente.getByRole('log')).toContainText('gostaria de tirar uma dúvida');

  await telaDentista.getByRole('button', { name: new RegExp(nomePaciente) }).click();
  await expect(telaDentista.getByRole('log')).toContainText('gostaria de tirar uma dúvida');
  await telaDentista.getByRole('button', { name: 'Aceitar conversa' }).click();
  await telaDentista.getByPlaceholder('Digite sua mensagem...').fill('Claro, pode perguntar!');
  await telaDentista.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(telaPaciente.getByRole('log')).toContainText('Claro, pode perguntar!');
});
