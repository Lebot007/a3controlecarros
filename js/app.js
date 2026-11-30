import * as banco from "./banco.js";
import * as ui from "./ui.js";
import { criarSimulacao } from "./simulacao.js";

let painelAberto = false;
let usuarioId = null; // id da conta logada (UUID do Supabase Auth); null = visitante

async function refrescarRelatorio() {
    if (!painelAberto || !usuarioId) return;

    const { data } = await banco.buscarMovimentacoes(usuarioId);
    ui.atualizarRelatorio(data || []);
}

/* ---------- reconciliação pátio x banco ----------
   Movimentações abertas (sem hora_saida) cujo carro não está no pátio
   viram "fantasmas": o painel mostraria mais carros estacionados do que
   vagas existem. Isso acontecia ao recarregar a página ou sair da conta
   no meio da simulação. Aqui, ao entrar na conta (ou recarregar logado):
   - a movimentação aberta mais recente de cada vaga livre volta para o
     pátio e sai normalmente quando o tempo dela acabar;
   - as demais (vaga já ocupada por outro carro) são encerradas: o carro
     saiu antes de o próximo ocupar a vaga. A TRIGGER calcula tempo e valor. */

let reconciliando = null;

function reconciliarPatio() {
    if (!reconciliando) {
        reconciliando = reconciliar().finally(() => { reconciliando = null; });
    }
    return reconciliando;
}

async function reconciliar() {
    if (!usuarioId) return;

    const { data, error } = await banco.buscarAbertas(usuarioId);
    if (error || !data?.length) return;

    const noPatio = simulacao.listarEstacionados();
    const placasNoPatio = new Set(noPatio.map(c => c.placa));
    const vagasOcupadas = new Set(noPatio.map(c => c.vaga));
    const agora = Date.now();
    const restaurar = [];
    const encerrar = [];

    // data vem da mais recente para a mais antiga
    data.forEach((m, i) => {
        const placa = m.veiculo?.placa;
        const vaga = m.vaga?.numero;
        if (placasNoPatio.has(placa)) return; // o carro ainda está no pátio

        // 1 s real = 1 min simulado (na velocidade 1x)
        const decorrido = Math.min(240, (agora - new Date(m.hora_entrada).getTime()) / 1000);

        if (vaga && !vagasOcupadas.has(vaga)) {
            vagasOcupadas.add(vaga);
            restaurar.push({ movId: m.id, horaEntrada: m.hora_entrada, placa, cor: m.veiculo?.cor, modelo: m.veiculo?.modelo, vaga, decorrido });
            return;
        }

        // Vaga ocupada: o carro saiu antes da próxima entrada nessa vaga
        const proxima = data.slice(0, i).reverse().find(o => o.vaga?.numero === vaga);
        const ate = proxima ? new Date(proxima.hora_entrada).getTime() : agora;
        const minutos = Math.min(240, Math.max(1, (ate - new Date(m.hora_entrada).getTime()) / 1000));
        encerrar.push(banco.encerrarMovimentacao(m.id, m.hora_entrada, usuarioId, minutos));
    });

    simulacao.restaurar(restaurar).forEach(c => ui.mostrarEstacionado(c.cor, c.vaga));
    await Promise.all(encerrar);
}

async function aplicarAuth(session) {
    painelAberto = !!session;
    usuarioId = session?.user?.id ?? null;
    ui.setPainelAberto(painelAberto, session?.user?.email || "");

    if (painelAberto) {
        // Ao entrar na conta, o relatório é recarregado do banco:
        // os dados salvos anteriormente voltam a aparecer.
        await reconciliarPatio();
        await refrescarRelatorio();
    } else {
        ui.atualizarRelatorio([]);
    }
}

banco.aoMudarAuth(session => aplicarAuth(session));

async function tentarLogin() {
    const email = document.getElementById("emailAdmin").value.trim();
    const senha = document.getElementById("senhaAdmin").value;

    if (!email || !senha) {
        alert("Preencha email e senha.");
        return;
    }

    const { error } = await banco.login(email, senha);

    if (error) {
        alert("Erro no login: " + error.message);
        return;
    }

    document.getElementById("modalLogin").classList.add("oculto");
}

const simulacao = criarSimulacao({
    aoTick: ui.atualizarTimer,

    aoIniciar: () => ui.setStatus("Simulação rodando", "rodando"),

    aoPausar: () => ui.setStatus("Simulação pausada", "pausada"),

    aoReiniciar: async () => {
        // REINICIAR = apaga apenas os dados DA CONTA logada (visitante não apaga nada)
        await banco.limparMovimentacoes(usuarioId);
        banco.novaSessao();
        ui.limparCena();
        ui.atualizarTimer(0);
        await refrescarRelatorio();
    },

    aoEntrarCarro: carro => {
        if (usuarioId) {
            // Só grava no banco se houver conta logada (dados ficam salvos nela)
            banco
                .registrarEntrada({
                    placa: carro.placa,
                    cor: carro.cor,
                    modelo: carro.modelo,
                    vaga: carro.vaga,
                    sessao: banco.getSessaoAtual(),
                    user_id: usuarioId,
                })
                .then(refrescarRelatorio);
        }

        ui.animarEntrada(carro.cor, carro.vaga);
    },

    aoSairCarro: carro => {
        if (usuarioId) {
            // 1 segundo de simulação = 1 minuto de permanência
            const minutos = carro.momento - carro.entrou;
            const saida = carro.movId
                // carro restaurado do banco: já sabemos qual movimentação fechar
                ? banco.encerrarMovimentacao(carro.movId, carro.horaEntrada, usuarioId, minutos)
                : banco.registrarSaida(carro.placa, banco.getSessaoAtual(), usuarioId, minutos);

            saida.then(refrescarRelatorio);
        }

        ui.animarSaida(carro.vaga);
    },
});

/* ---------- botões ---------- */

document.getElementById("btnIniciar").addEventListener("click", () => {
    if (simulacao.estaFinalizada()) simulacao.reiniciar();
    simulacao.iniciar();
});

document.getElementById("btnPausar").addEventListener("click", () => {
    simulacao.pausar();
});

document.getElementById("btnReiniciar").addEventListener("click", () => {
    simulacao.reiniciar();
});

[1, 2, 3].forEach(v => {
    document.getElementById(`btn${v}x`).addEventListener("click", () => {
        simulacao.setVelocidade(v);
        ui.setVelocidade(v);
    });
});

/* ---------- login / logout / exportar ---------- */

const modal = document.getElementById("modalLogin");

document.getElementById("btnAbrirLogin").addEventListener("click", () => {
    modal.classList.remove("oculto");
});

document.getElementById("btnFecharLogin").addEventListener("click", () => {
    modal.classList.add("oculto");
});

modal.addEventListener("click", e => {
    if (e.target === modal) modal.classList.add("oculto");
});

document.addEventListener("keydown", e => {
    if (e.key === "Escape") modal.classList.add("oculto");
});

document.getElementById("btnEntrar").addEventListener("click", tentarLogin);

document.getElementById("btnSair").addEventListener("click", async () => {
    await banco.logout();
});

document.getElementById("btnExportar").addEventListener("click", async () => {
    const sessao = banco.getSessaoAtual();
    const { data } = await banco.buscarMovimentacoes(usuarioId);
    ui.exportarPDF(data || [], sessao, banco.getVagas());
});

/* ---------- início: NÃO apaga mais nada do banco ----------
   Antes, todo carregamento de página executava limparMovimentacoes() +
   resetarSessao(), o que destruía os dados salvos. Agora os dados da
   conta persistem no Supabase: quem recarrega a página já logado (ou faz
   login de novo) vê o relatório restaurado automaticamente. */

async function iniciarApp() {
    await banco.carregarReferencias();
    ui.rotularVagas(banco.getVagas());

    ui.setVelocidade(1);
    await aplicarAuth(await banco.sessaoAtiva());
}

iniciarApp();
