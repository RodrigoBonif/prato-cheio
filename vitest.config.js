// Os testes rodam contra um PostgreSQL de verdade, num banco SEPARADO do de
// desenvolvimento (pratocheio_teste), porque cada teste apaga as tabelas.
const BANCO_DE_TESTE = 'postgres://pratocheio:pratocheio@localhost:5432/pratocheio_teste';

export default {
  test: {
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL || BANCO_DE_TESTE },
    // Todos os arquivos usam o mesmo banco e chamam limparBanco(): se rodassem em
    // paralelo, um apagaria os dados do outro (risco previsto no ADR 0001).
    fileParallelism: false
  }
};
