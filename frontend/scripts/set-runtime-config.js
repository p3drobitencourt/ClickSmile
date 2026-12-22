const fs = require('fs');
const path = require('path');

// BACKEND_URL (opcional na Vercel): endereço público do backend, usado pelo WebSocket.
const backendUrl = process.env.BACKEND_URL || 'https://clicksmile-backend.onrender.com';

const out = {
  backendUrl,
};

const outPath = path.join(__dirname, '..', 'src', 'assets', 'runtime.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log('Wrote runtime config to', outPath, 'with', out);
