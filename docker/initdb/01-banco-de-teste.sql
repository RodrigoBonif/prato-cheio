-- Roda só na primeira vez que o volume do PostgreSQL é criado.
-- O banco "pratocheio" (desenvolvimento) é criado pelo POSTGRES_DB do compose;
-- este cria o banco separado usado por `npm test`, que apaga as tabelas a cada teste.
CREATE DATABASE pratocheio_teste OWNER pratocheio;
