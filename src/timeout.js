// Laboratório de tempo limite com cancelamento e prazo compartilhado.
// Ideia central: o limite pertence à operação inteira, não a cada etapa.
// Se cada uma das três etapas ganha 2 segundos próprios, quem chamou pode
// esperar 6 segundos. Com um prazo único de 2 segundos, a espera total
// nunca passa de 2 segundos, e cada etapa recebe só o que ainda resta.

export class ErroTempoLimite extends Error {
  constructor(limiteMs, etapa = null) {
    super(etapa
      ? `Tempo limite de ${limiteMs} ms esgotado na etapa "${etapa}".`
      : `Tempo limite de ${limiteMs} ms esgotado.`);
    this.name = "ErroTempoLimite";
    this.codigo = "TEMPO_LIMITE";
    this.limiteMs = limiteMs;
    this.etapa = etapa;
  }
}

export class ErroCancelamento extends Error {
  constructor(motivo = "Operação cancelada por quem chamou.") {
    super(motivo);
    this.name = "ErroCancelamento";
    this.codigo = "CANCELADO";
  }
}

function validarLimite(limiteMs) {
  if (!Number.isFinite(limiteMs) || limiteMs <= 0) {
    throw new TypeError("O limite precisa ser um número positivo de milissegundos.");
  }
}

// Um prazo é um instante final, não uma duração solta. Criar um prazo filho
// nunca estende o pai: o filho termina no menor instante entre os dois.
export function criarPrazo(limiteMs, { agora = Date.now } = {}) {
  validarLimite(limiteMs);
  const inicio = agora();
  const fim = inicio + limiteMs;
  return {
    limiteMs,
    inicio,
    fim,
    decorridoMs() { return Math.max(0, agora() - inicio); },
    restanteMs() { return Math.max(0, fim - agora()); },
    expirado() { return agora() >= fim; },
    filho(limiteFilhoMs) {
      validarLimite(limiteFilhoMs);
      const restante = Math.max(0, fim - agora());
      const limiteEfetivo = Math.min(limiteFilhoMs, restante);
      // Filho com zero restante nasce expirado, sem inventar tempo novo.
      return {
        limiteMs: limiteEfetivo,
        inicio: agora(),
        fim: agora() + limiteEfetivo,
        decorridoMs() { return Math.max(0, agora() - this.inicio); },
        restanteMs() { return Math.max(0, this.fim - agora()); },
        expirado() { return agora() >= this.fim; },
      };
    },
  };
}

// Executa uma operação com limite. A operação recebe um AbortSignal: quando
// o tempo acaba, o sinal é abortado para o trabalho de verdade parar (uma
// requisição HTTP, por exemplo), e não apenas para quem chamou desistir de
// esperar. Cancelamento externo é distinguido do tempo limite.
export async function executarComTempoLimite(operacao, {
  limiteMs,
  sinalExterno = null,
  agendar = (fn, ms) => setTimeout(fn, ms),
  cancelarAgendamento = (id) => clearTimeout(id),
} = {}) {
  validarLimite(limiteMs);
  if (sinalExterno?.aborted) throw new ErroCancelamento();

  const controlador = new AbortController();
  let temporizador = null;
  let aoCancelarExterno = null;

  const promessaLimite = new Promise((_, rejeitar) => {
    temporizador = agendar(() => {
      const erro = new ErroTempoLimite(limiteMs);
      controlador.abort(erro);
      rejeitar(erro);
    }, limiteMs);
    if (sinalExterno) {
      aoCancelarExterno = () => {
        const erro = new ErroCancelamento();
        controlador.abort(erro);
        rejeitar(erro);
      };
      sinalExterno.addEventListener("abort", aoCancelarExterno, { once: true });
    }
  });

  try {
    const resultado = Promise.resolve().then(() => operacao(controlador.signal));
    // Se o limite vencer, uma rejeição tardia da operação não vira erro solto.
    resultado.catch(() => {});
    return await Promise.race([resultado, promessaLimite]);
  } finally {
    if (temporizador !== null) cancelarAgendamento(temporizador);
    if (sinalExterno && aoCancelarExterno) {
      sinalExterno.removeEventListener("abort", aoCancelarExterno);
    }
  }
}

// Etapas em sequência dividindo um único prazo. Cada etapa recebe o sinal e
// o tempo que ainda resta; etapa que começa sem tempo nem é chamada, e o
// erro nomeia a etapa onde o prazo acabou.
export async function executarEtapas(etapas, {
  limiteTotalMs,
  agora = Date.now,
  agendar,
  cancelarAgendamento,
} = {}) {
  validarLimite(limiteTotalMs);
  const prazo = criarPrazo(limiteTotalMs, { agora });
  const resultados = [];
  const tempos = [];

  for (const etapa of etapas) {
    const restante = prazo.restanteMs();
    if (restante <= 0) throw new ErroTempoLimite(limiteTotalMs, etapa.nome);
    const inicioEtapa = agora();
    try {
      const valor = await executarComTempoLimite(
        (sinal) => etapa.executar({ sinal, restanteMs: restante, prazo }),
        { limiteMs: restante, agendar, cancelarAgendamento },
      );
      resultados.push(valor);
      tempos.push({ nome: etapa.nome, duracaoMs: agora() - inicioEtapa });
    } catch (erro) {
      if (erro instanceof ErroTempoLimite) {
        throw new ErroTempoLimite(limiteTotalMs, etapa.nome);
      }
      throw erro;
    }
  }
  return { resultados, tempos, decorridoMs: prazo.decorridoMs(), restanteMs: prazo.restanteMs() };
}

// Quanto quem chamou pode esperar no pior caso, nos dois desenhos.
export function piorEsperaMs({ etapas, limitePorEtapaMs, limiteTotalMs }) {
  validarLimite(limitePorEtapaMs);
  validarLimite(limiteTotalMs);
  return {
    comLimitePorEtapaMs: etapas * limitePorEtapaMs,
    comPrazoCompartilhadoMs: limiteTotalMs,
  };
}
