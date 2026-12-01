import { criarApp } from './app.js';
import { migrar } from './db.js';

const porta = process.env.PORT || 3000;

try {
  await migrar();
  console.log('banco pronto (PostgreSQL)');
} catch (erro) {
  console.error(`não foi possível conectar ao PostgreSQL: ${erro.message}`);
  console.error('confira o DATABASE_URL (.env) e se o banco está no ar: npm run db:subir');
  process.exit(1);
}

criarApp().listen(porta, () => {
  console.log(`Prato Cheio rodando em http://localhost:${porta}`);
});
