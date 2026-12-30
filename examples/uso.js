import { executarEtapas, piorEsperaMs } from "../src/timeout.js";

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Três etapas dividindo um prazo único de 900 ms.
const { resultados, tempos, restanteMs } = await executarEtapas([
  { nome: "buscar cadastro", executar: async () => { await esperar(200); return "cadastro"; } },
  { nome: "consultar saldo", executar: async () => { await esperar(300); return "saldo"; } },
  { nome: "montar resposta", executar: async () => { await esperar(100); return "resposta"; } },
], { limiteTotalMs: 900 });

console.log("Resultados:", resultados.join(", "));
for (const tempo of tempos) console.log(`- ${tempo.nome}: ${tempo.duracaoMs} ms`);
console.log(`Sobraram ${restanteMs} ms do prazo de 900 ms.`);

// O mesmo desenho com limite próprio por etapa esperaria muito mais.
const pior = piorEsperaMs({ etapas: 3, limitePorEtapaMs: 2000, limiteTotalMs: 2000 });
console.log(`Pior espera com 2 s por etapa: ${pior.comLimitePorEtapaMs} ms.`);
console.log(`Pior espera com prazo compartilhado de 2 s: ${pior.comPrazoCompartilhadoMs} ms.`);

// E quando uma etapa estoura, o erro diz onde o prazo acabou.
try {
  await executarEtapas([
    { nome: "buscar cadastro", executar: () => esperar(100) },
    { nome: "gerar relatorio", executar: () => esperar(5000) },
  ], { limiteTotalMs: 400 });
} catch (erro) {
  console.log(`Erro esperado: ${erro.message} (código ${erro.codigo})`);
}
