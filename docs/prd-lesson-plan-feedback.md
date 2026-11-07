# PRD — Feedback e refinamento do plano de aula

Complementa [`prd.md`](prd.md) §4.1, em arquivo próprio porque o PRD está no limite de 300 linhas.

**Decisão da usuária em 06/11/2026** (decisão 29 de [`architecture-core.md`](architecture/architecture-core.md) §12): substitui o desenho de 01/11/2026 (decisão 28), que avaliava o plano como "Bom/Ruim" com comentário e criava um plano novo a cada refinamento. Nada daquele desenho foi implementado. **Status:** implementado no backend; telas do app em `professor-ia-mobile`.

Desenho técnico em [`architecture-web-backend-domains-core.md`](architecture/architecture-web-backend-domains-core.md) §4.3, [`architecture-web-backend-api.md`](architecture/architecture-web-backend-api.md) §6.1 e [`architecture-web-ia.md`](architecture/architecture-web-ia.md) §8.4.

## Por que existe

A qualidade do plano é o principal risco do produto (`prd.md` §8). `success_rate` mede só se a geração terminou, não se o plano ficou bom. Guardar cada versão com o prompt enviado e a resposta do professor mostra o que ele rejeitou e o que pediu para ajustar.

**O feedback não treina o modelo.** O provedor é trocável pelo painel, então o projeto não depende de treino específico de um deles. O ciclo é da equipe: ler as versões rejeitadas e os pedidos de ajuste, mudar o prompt e subir `prompt_version`.

## Fluxo

**User story:** Como professor, quero dizer se o plano gerado serve e, se não servir, pedir outro ou um ajuste, sem preencher o formulário de novo.

Com o plano concluído, o professor escolhe uma de três ações:

| Botão | Ação | Resultado |
|---|---|---|
| Ok | Aprovar | O plano fica aprovado; nada é gerado |
| Não | Gerar de novo | Nova versão gerada só com os campos do formulário, do zero |
| Detalhar | Detalhar | O professor descreve o ajuste; nova versão parte da atual e muda só o que foi pedido |

"Gerar de novo" e "Detalhar" seguem o mesmo acompanhamento de status de §4.1. A nova versão também recebe as três ações, até o professor aprovar ou atingir o limite.

| Estado na tela | Como se reconhece |
|---|---|
| Gerando | `PENDING` ou `PROCESSING` |
| Aguardando feedback | `COMPLETED` sem versão aprovada |
| Aprovado | `COMPLETED` com versão aprovada |
| Erro | `FAILED`, com o "tentar novamente" de §4.1 |

## Critérios de aceite

- [x] Cada geração vira uma versão do mesmo plano; as versões anteriores continuam guardadas.
- [x] Só a versão mais recente, concluída e ainda sem resposta recebe feedback, e só enquanto o plano não tem versão aprovada.
- [x] Aprovar não gera nada e não conta em nenhum limite.
- [x] "Detalhar" exige descrição do ajuste, com até 1.000 caracteres; nas outras ações o texto é ignorado.
- [x] "Gerar de novo" não envia à IA o plano anterior; "Detalhar" envia o plano atual e pede para manter o que não foi pedido.
- [x] Cada plano aceita até 5 regenerações além da primeira geração (configurável); depois disso, só aprovar ou criar outro plano.
- [x] "Gerar de novo" e "Detalhar" contam no limite diário de 20 gerações por professor.
- [x] Duplo clique gera uma única versão nova.
- [x] Falha numa versão não apaga as anteriores; "tentar novamente" repete a mesma versão, sem contar no limite de regenerações.
- [x] O professor só dá feedback nos próprios planos; apagar o plano apaga todas as versões.
- [ ] Telas do app com os três botões, em `professor-ia-mobile`.

## Painel administrativo

Sem tela nova e sem mudança nos relatórios: o escopo continua em sete telas (`prd.md` §5). O relatório de taxa de aprovação por `prompt_version`/`model_used` e as colunas de avaliação e comentário na exportação, previstos na decisão 28, saíram do escopo.

## App mobile

As telas ficam em `professor-ia-mobile`. Este repositório entrega o endpoint e o schema OpenAPI, só com acréscimos, sem alterar o que o app instalado já usa.

## Fora do MVP

- Treino ou ajuste fino de modelo com o feedback.
- Uso automático de versões aprovadas no prompt.
- Comentário livre na aprovação ou na rejeição.
- Edição direta do conteúdo pelo professor (segue fora, §4.1).
- Feedback por etapa do plano.
- Desfazer a aprovação ou voltar a uma versão anterior.
