// Mesma lógica de src/timeout.js, adaptada para a demonstração no navegador:
// as etapas dividem um prazo único e cada uma recebe o tempo que resta.

const log = document.getElementById("log");
const barras = document.getElementById("barras");
const resumo = document.getElementById("resumo");

function linha(classe, texto) {
  const div = document.createElement("div");
  div.className = `linha-log ${classe}`;
  const ponto = document.createElement("span");
  ponto.className = "ponto";
  div.append(ponto, document.createTextNode(texto));
  log.append(div);
}

function numero(id, padrao) {
  const valor = Number(document.getElementById(id).value);
  return Number.isFinite(valor) && valor >= 0 ? valor : padrao;
}

document.getElementById("simular").addEventListener("click", () => {
  log.replaceChildren();
  barras.replaceChildren();
  const prazo = Math.max(300, numero("prazo", 2000));
  const porEtapa = Math.max(300, numero("por-etapa", 2000));
  const etapas = [
    { nome: "Buscar cadastro", duracao: numero("etapa1", 700) },
    { nome: "Consultar saldo", duracao: numero("etapa2", 900) },
    { nome: "Montar resposta", duracao: numero("etapa3", 600) },
  ];

  let decorrido = 0;
  let estourou = null;
  for (const etapa of etapas) {
    const restante = prazo - decorrido;
    if (restante <= 0) {
      linha("bloqueada", `${etapa.nome}: nem começou, o prazo de ${prazo} ms já tinha acabado.`);
      estourou = etapa.nome;
      break;
    }
    if (etapa.duracao > restante) {
      linha("bloqueada", `${etapa.nome}: precisava de ${etapa.duracao} ms, restavam ${restante} ms. Tempo limite esgotado nesta etapa e o sinal de cancelamento foi acionado.`);
      decorrido = prazo;
      estourou = etapa.nome;
      break;
    }
    decorrido += etapa.duracao;
    linha("ok", `${etapa.nome}: concluiu em ${etapa.duracao} ms. Restam ${prazo - decorrido} ms do prazo.`);
  }

  const piorSemPrazo = etapas.length * porEtapa;
  const dados = [
    { rotulo: "Pior espera sem prazo", valor: piorSemPrazo },
    { rotulo: "Pior espera com prazo", valor: prazo },
    { rotulo: "Espera nesta simulação", valor: decorrido },
  ];
  const maior = Math.max(...dados.map((d) => d.valor));
  for (const dado of dados) {
    const linhaBarra = document.createElement("div");
    linhaBarra.className = "barra-linha";
    const rotulo = document.createElement("span");
    rotulo.textContent = dado.rotulo;
    const barra = document.createElement("div");
    barra.className = "barra";
    const preenchimento = document.createElement("div");
    preenchimento.style.width = `${Math.round((dado.valor / maior) * 100)}%`;
    barra.append(preenchimento);
    const valor = document.createElement("span");
    valor.textContent = `${dado.valor} ms`;
    linhaBarra.append(rotulo, barra, valor);
    barras.append(linhaBarra);
  }

  resumo.innerHTML = estourou
    ? `O prazo acabou em <strong>${estourou}</strong> e quem chamou esperou <strong>${decorrido} ms</strong>. Sem prazo compartilhado, a pior espera seria de <strong>${piorSemPrazo} ms</strong>.`
    : `As três etapas couberam no prazo, com <strong>${prazo - decorrido} ms</strong> de sobra. Sem prazo compartilhado, a pior espera seria de <strong>${piorSemPrazo} ms</strong> em vez de <strong>${prazo} ms</strong>.`;
});
