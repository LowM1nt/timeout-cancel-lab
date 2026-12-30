# Laboratório de tempo limite com cancelamento

Projeto pessoal de estudo sobre tempo limite em integrações: o limite pertence à operação inteira, e não a cada etapa separada.

**Demonstração:** https://lowm1nt.github.io/timeout-cancel-lab/

## O problema

Três etapas com limite próprio de 2 segundos cada uma parecem seguras, mas quem chamou pode esperar 6 segundos no pior caso: 2 segundos na primeira, 2 na segunda e 2 na terceira. O limite que importa para quem está esperando é o da operação completa.

## O que ele faz

- Prazo como instante final: criado uma vez para a operação inteira, cada etapa recebe somente o tempo que ainda resta.
- Prazo filho nunca estende o pai: uma suboperação com limite maior termina no instante final do prazo pai.
- Execução com tempo limite acionando `AbortSignal`, para o trabalho de verdade parar quando o tempo acaba, e não apenas para quem chamou desistir de esperar.
- Cancelamento de quem chamou distinguido do tempo limite, com erros e códigos próprios (`TEMPO_LIMITE` e `CANCELADO`).
- Etapas em sequência dividindo o mesmo prazo: etapa sem tempo restante nem é chamada, e o erro nomeia a etapa onde o prazo acabou.
- Cálculo da pior espera nos dois desenhos, com limite por etapa e com prazo compartilhado.
- Relógio e agendador injetáveis, então os testes rodam de forma determinística.

## Como rodar

Requer Node.js 20 ou mais recente. Não há dependências para instalar.

```bash
npm test          # testes da lógica
npm run exemplo   # três etapas dividindo um prazo de 900 ms
```

A página em `web/` é a demonstração publicada no GitHub Pages. Para abrir localmente, sirva a pasta `web/` com qualquer servidor de arquivos estáticos.

## Estrutura

- `src/timeout.js`: lógica pura (prazo, prazo filho, execução com limite, etapas com prazo compartilhado e pior espera).
- `tests/timeout.test.js`: testes com o runner nativo do Node.
- `examples/uso.js`: exemplo executável.
- `web/`: demonstração no navegador, no padrão visual Releasy com destaque azul petróleo.

## O que eu aprendi

Tempo limite por chamada protege cada chamada, mas não protege quem está esperando pela operação inteira. A virada é tratar o limite como um prazo único que atravessa as etapas: cada etapa nova herda o que sobrou, nunca um limite novo. Também ficou claro que estourar o tempo sem acionar o cancelamento só esconde o problema, porque o trabalho continua rodando no servidor depois que quem chamou já desistiu. E separar tempo limite de cancelamento importa na hora de investigar: um é o serviço demorando, o outro é quem chamou mudando de ideia.
