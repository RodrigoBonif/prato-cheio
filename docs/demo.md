# Roteiro da demo — Prato Cheio

*Trabalho 3 · 3 minutos · outra pessoa precisa conseguir reproduzir só lendo isto*

## Antes de começar (5 min antes, fora do cronômetro)

```bash
npm install
cp .env.example .env
npm run db:subir      # PostgreSQL 16 no Docker
npm run db:migrar
npm start             # http://localhost:3000
```

Preparação:
- Abra **duas janelas** do navegador, uma normal (**Restaurante**) e uma anônima (**ONG**),
  porque cada uma guarda a própria sessão. Deixe as duas lado a lado, em `http://localhost:3000`.
- Deixe um terminal aberto na pasta do projeto, com fonte grande.
- Opcional, para começar do zero:
  `psql postgres://pratocheio:pratocheio@localhost:5432/pratocheio -c "TRUNCATE doacoes, sessoes, usuarios RESTART IDENTITY CASCADE"`.
- Plano B, se a rede ou o Docker falharem: mostrar as telas em `docs/evidencias/telas/` (01 a 10),
  na mesma ordem do roteiro.

## Roteiro (3 minutos)

| Tempo | O que mostrar | O que se prova |
|---|---|---|
| 0:00–0:15 | O problema em uma frase | por que o produto existe |
| 0:15–1:05 | Restaurante publica, ONG reserva | o produto funciona de ponta a ponta, integrado e no PostgreSQL |
| 1:05–1:40 | Caso de erro: cancelar uma doação que acabou de ser reservada | o limite foi pensado (409) |
| 1:40–2:05 | ONG confirma a retirada; restaurante vê o fim do ciclo | as 3 histórias funcionam juntas |
| 2:05–2:35 | Evidência da integração: testes + CI | não é só "na minha máquina" |
| 2:35–3:00 | Limitações | sabemos onde estamos |

## Passo a passo reproduzível

**0:00 — Problema.** Fale: *"Restaurante joga comida boa fora no fim do dia e ONG não fica sabendo.
O Prato Cheio avisa a ONG, deixa ela reservar sem disputa e fecha o ciclo quando ela retira."*

**0:15 — Restaurante publica** (janela Restaurante)
1. Clique em **Criar conta** → Sou: **Restaurante** → Nome `Cantina da Praça`, e-mail
   `cantina@demo.dev`, senha `segredo123`, telefone `47 99999-0000`, endereço `Rua das Flores, 10`
   → **Criar conta**.
2. Clique em **Publicar doação** sem preencher nada → aparece *"informe o tipo de alimento"*. Isso
   mostra a validação do servidor.
3. Preencha `Marmitas`, `20 porções`, a validade de **amanhã**, `hoje, das 18h às 20h` →
   **Publicar**. Repita com `Pães`, `30 unidades`.
   → Esperado: as duas aparecem em "Minhas doações" com o selo **Disponível**.

**0:40 — ONG reserva** (janela ONG)
4. Clique em **Criar conta** → Sou: **ONG** → `Mãos Amigas`, `ong@demo.dev`, `segredo123`,
   telefone `47 98888-0000` → **Criar conta**.
   → Esperado: o feed mostra as duas doações, com o endereço e o telefone da Cantina.
5. Clique em **Reservar doação** em **Marmitas**.
   → Esperado: *"Doação reservada…"*, e Marmitas sai do feed.

**1:05 — Caso de erro** (janela Restaurante, **sem recarregar**)
6. Fale: *"A tela do restaurante está desatualizada e ainda mostra o botão de cancelar Marmitas."*
   Clique em **Cancelar doação** em **Marmitas** → confirme.
   → Esperado: *"não é possível cancelar: a doação já está reservada"*. A lista recarrega e
   Marmitas aparece **Reservada por Mãos Amigas · 47 98888-0000**.
   Fale: *"Quem decide é um UPDATE condicional no banco. Testamos 10 rodadas de cancelar e reservar
   ao mesmo tempo no PostgreSQL, e só um dos dois vence."*
7. Cancele **Pães** (que está disponível) → o selo muda para **Cancelada**.

**1:40 — Fecha o ciclo** (janela ONG)
8. Abra a aba **Minhas reservas** → **Confirmar retirada** em Marmitas → o selo muda para **Retirada**.
9. Na janela Restaurante, recarregue (F5) → aparece *"Retirada por Mãos Amigas em …"*.

**2:05 — Evidência** (terminal)
10. Rode `npm test` → **61 testes passando no PostgreSQL** (cerca de 8 s). Aponte para
    `tests/integracao.test.js` (4 cenários entre funcionalidades).
11. Mostre no navegador a aba **Actions** do GitHub com o CI verde (PostgreSQL + testes + fumaça) e
    o `git log --graph --oneline` com os 4 merges.

**2:35 — Limitações** (fale, sem tela)
- O "hoje" da validade depende do fuso do servidor. Fixamos `America/Sao_Paulo`, mas o ideal é o
  cliente mandar o fuso.
- A sessão não expira. Também não há recuperação de senha, nem aviso por e-mail ou WhatsApp para
  a ONG quando sai uma doação nova: ela precisa abrir o app.
- A ONG não consegue desistir de uma reserva (`reservada → disponivel`), e o aviso de erro aparece
  no topo do formulário, não no cartão.
- Só testamos o layout em uma tela estreita no Chrome, não em celular real.

## Testado por

Outro integrante executou este roteiro sem ajuda: **[nome]**, em **[data]**.
Se ele travou em algum passo, o roteiro está incompleto: corrija antes de entregar.
