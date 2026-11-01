# PRD — Feedback e refinamento do plano de aula

Complementa [`prd.md`](prd.md) §4.1, em arquivo próprio porque o PRD está no limite de 300 linhas.

**Decisão da usuária em 01/11/2026:** o feedback sai da lista "Fora do MVP" de §4.1 e entra no MVP junto com o refinamento. **Status:** backend, relatórios e exportação implementados; as telas do app seguem pendentes em `professor-ia-mobile`.

Desenho técnico em [`architecture-web-backend-domains-core.md`](architecture/architecture-web-backend-domains-core.md) §4.3 e [`architecture-web-ia.md`](architecture/architecture-web-ia.md) §8.4.

## Por que existe

A qualidade do plano é o principal risco do produto (`prd.md` §8), e hoje não há sinal do professor sobre ela. `success_rate` mede só se a geração terminou, não se o plano ficou bom.

**O feedback não treina o modelo.** O provedor é trocável pelo painel, então o projeto não depende de treino específico de um deles. O ciclo é da equipe: ler as avaliações, ajustar o prompt, subir `prompt_version` e comparar a aprovação entre versões.

## Avaliação do plano

**User story:** Como professor, quero dizer se o plano ficou bom ou ruim e explicar o motivo, para ajudar a melhorar os próximos.

**Fluxo:**
1. Com o plano concluído, o professor marca "Bom" ou "Ruim".
2. Opcionalmente, escreve um comentário.
3. Pode mudar a avaliação depois.

**Critérios de aceite:**
- [x] Só plano em "Concluído" pode ser avaliado.
- [x] Cada plano tem no máximo uma avaliação; avaliar de novo substitui a anterior.
- [x] O comentário é opcional, com até 1.000 caracteres, e não é enviado ao provedor de IA.
- [x] O professor só avalia os próprios planos.

## Refinamento do plano

**User story:** Como professor, quero pedir ajustes em um plano pronto, como mais detalhes em uma etapa, sem preencher o formulário de novo.

**Fluxo:**
1. Com o plano concluído, o professor descreve o que quer mudar.
2. O sistema aceita o pedido e gera um novo plano em segundo plano, com o mesmo acompanhamento de status de §4.1.
3. O plano original continua disponível, com a própria avaliação.

**Critérios de aceite:**
- [x] Só plano em "Concluído" pode ser refinado.
- [x] O pedido é obrigatório, com até 1.000 caracteres.
- [x] Refinar nunca altera o plano original.
- [x] Cada refinamento conta no limite diário de 20 gerações por professor.
- [x] Apagar o plano original não apaga as versões refinadas.

## Painel administrativo

Sem tela nova: o escopo continua em sete telas (`prd.md` §5). Esta decisão amplia os relatórios existentes de planos de aula (§4.5):

- **Relatório:** total de avaliações, positivas, negativas e taxa de aprovação (`positivas / avaliadas`), por `prompt_version` e `model_used`.
- **Exportação:** avaliação e comentário como colunas da exportação de planos, que é onde a equipe lê os comentários.

## App mobile

As telas ficam em `professor-ia-mobile`. Este repositório entrega os endpoints e o schema OpenAPI, só com acréscimos, sem alterar o que o app instalado já usa.

## Fora do MVP

- Treino ou ajuste fino de modelo com as avaliações.
- Uso automático de avaliações ou planos aprovados no prompt.
- Edição direta do conteúdo pelo professor (segue fora, §4.1).
- Avaliação por etapa do plano.
