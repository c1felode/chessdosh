export const clientOrigins = (process.env.CLIENT_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000,https://chessdosh.vercel.app')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
