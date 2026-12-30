import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ErroTempoLimite, ErroCancelamento, criarPrazo,
  executarComTempoLimite, executarEtapas, piorEsperaMs,
} from "../src/timeout.js";

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

test("prazo conta o restante e expira no instante final", () => {
  let agora = 1000;
  const prazo = criarPrazo(2000, { agora: () => agora });
  agora = 2500;
  assert.equal(prazo.decorridoMs(), 1500);
  assert.equal(prazo.restanteMs(), 500);
  assert.equal(prazo.expirado(), false);
  agora = 3000;
  assert.equal(prazo.restanteMs(), 0);
  assert.equal(prazo.expirado(), true);
});

test("prazo filho nunca estende o pai", () => {
  let agora = 0;
  const pai = criarPrazo(2000, { agora: () => agora });
  agora = 1500;
  const filho = pai.filho(5000);
  assert.equal(filho.limiteMs, 500);
  assert.equal(filho.fim, 2000);
});

test("prazo filho menor que o restante mantém o próprio limite", () => {
  const pai = criarPrazo(2000, { agora: () => 0 });
  const filho = pai.filho(300);
  assert.equal(filho.limiteMs, 300);
});

test("limite inválido é recusado", () => {
  assert.throws(() => criarPrazo(0), TypeError);
  assert.throws(() => criarPrazo(-5), TypeError);
  assert.throws(() => criarPrazo(Number.NaN), TypeError);
});

test("operação rápida devolve o resultado", async () => {
  const valor = await executarComTempoLimite(async () => 42, { limiteMs: 1000 });
  assert.equal(valor, 42);
});

test("operação lenta estoura o tempo limite com código próprio", async () => {
  await assert.rejects(
    executarComTempoLimite(() => esperar(200), { limiteMs: 30 }),
    (erro) => erro instanceof ErroTempoLimite && erro.codigo === "TEMPO_LIMITE" && erro.limiteMs === 30,
  );
});

test("o sinal é abortado quando o tempo acaba, para o trabalho parar", async () => {
  let sinalRecebido = null;
  await assert.rejects(
    executarComTempoLimite((sinal) => { sinalRecebido = sinal; return esperar(200); }, { limiteMs: 30 }),
    ErroTempoLimite,
  );
  assert.equal(sinalRecebido.aborted, true);
  assert.ok(sinalRecebido.reason instanceof ErroTempoLimite);
});

test("cancelamento externo é distinguido do tempo limite", async () => {
  const controlador = new AbortController();
  const promessa = executarComTempoLimite(() => esperar(200), {
    limiteMs: 5000, sinalExterno: controlador.signal,
  });
  controlador.abort();
  await assert.rejects(promessa, (erro) => erro instanceof ErroCancelamento && erro.codigo === "CANCELADO");
});

test("sinal externo já abortado nem chama a operação", async () => {
  const controlador = new AbortController();
  controlador.abort();
  let chamou = false;
  await assert.rejects(
    executarComTempoLimite(() => { chamou = true; }, { limiteMs: 100, sinalExterno: controlador.signal }),
    ErroCancelamento,
  );
  assert.equal(chamou, false);
});

test("erro da operação sobe sem virar tempo limite", async () => {
  await assert.rejects(
    executarComTempoLimite(async () => { throw new Error("falha de rede"); }, { limiteMs: 1000 }),
    /falha de rede/,
  );
});

test("etapas dividem o mesmo prazo e cada uma vê o restante", async () => {
  const restantes = [];
  const { resultados } = await executarEtapas([
    { nome: "buscar", executar: async ({ restanteMs }) => { restantes.push(restanteMs); await esperar(20); return "a"; } },
    { nome: "gravar", executar: async ({ restanteMs }) => { restantes.push(restanteMs); return "b"; } },
  ], { limiteTotalMs: 1000 });
  assert.deepEqual(resultados, ["a", "b"]);
  assert.ok(restantes[0] <= 1000 && restantes[1] < restantes[0]);
});

test("o erro nomeia a etapa onde o prazo acabou", async () => {
  await assert.rejects(
    executarEtapas([
      { nome: "buscar", executar: () => esperar(10) },
      { nome: "relatorio", executar: () => esperar(500) },
    ], { limiteTotalMs: 60 }),
    (erro) => erro instanceof ErroTempoLimite && erro.etapa === "relatorio" && erro.limiteMs === 60,
  );
});

test("etapa sem tempo restante nem é chamada", async () => {
  let chamouTerceira = false;
  await assert.rejects(
    executarEtapas([
      { nome: "lenta", executar: () => esperar(80) },
      { nome: "terceira", executar: () => { chamouTerceira = true; } },
    ], { limiteTotalMs: 40 }),
    ErroTempoLimite,
  );
  assert.equal(chamouTerceira, false);
});

test("pior espera: limite por etapa multiplica, prazo compartilhado não", () => {
  const pior = piorEsperaMs({ etapas: 3, limitePorEtapaMs: 2000, limiteTotalMs: 2000 });
  assert.equal(pior.comLimitePorEtapaMs, 6000);
  assert.equal(pior.comPrazoCompartilhadoMs, 2000);
});

test("temporizador é cancelado quando a operação termina antes", async () => {
  let cancelou = false;
  const valor = await executarComTempoLimite(async () => "ok", {
    limiteMs: 1000,
    agendar: (fn, ms) => setTimeout(fn, ms),
    cancelarAgendamento: (id) => { cancelou = true; clearTimeout(id); },
  });
  assert.equal(valor, "ok");
  assert.equal(cancelou, true);
});
