export const environment = {
  production: true,
  // Vazio de propósito: a API é chamada em /api no mesmo domínio e a Vercel repassa ao Render
  // (vercel.json). Assim o cookie de sessão é do próprio site e não é bloqueado por Safari/Brave/Firefox.
  apiUrl: '',
  // WebSocket não passa pelo rewrite da Vercel, então vai direto ao backend.
  // Pode ser trocado sem novo código pela variável BACKEND_URL (assets/runtime.json).
  wsUrl: 'https://clicksmile-backend.onrender.com',
};
