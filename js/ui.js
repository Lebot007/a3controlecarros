const $ = id => document.getElementById(id);

const els = {
    timer: $("tempoSimulacao"),
    status: $("statusSimulacao"),
    velBadge: $("velocidadeAtual"),
    mapa: document.querySelector(".mapa"),
    pista: document.querySelector(".pista"),
    tabela: $("tabela"),
    vazio: $("mensagemVazio"),
    total: $("totalVeiculos"),
    estacionados: $("totalEstacionados"),
    saidas: $("totalSaidas"),
    tempoMedio: $("tempoMedio"),
    faturamento: $("faturamentoTotal"),
};

let velocidadeAtual = 1;
let idsVistos = new Set();

let timeouts = new Set();

export function agendar(fn, ms) {
    const id = setTimeout(() => {
        timeouts.delete(id);
        fn();
    }, ms);

    timeouts.add(id);
    return id;
}

export function cancelarAgendamentos() {
    timeouts.forEach(clearTimeout);
    timeouts.clear();
}

export function formatarRelogio(seg) {
    const s = Math.max(0, Math.floor(seg));
    const m = String(Math.floor(s / 60)).padStart(2, "0");
    const r = String(s % 60).padStart(2, "0");
    return `${m}:${r}`;
}

export function formatarHora(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

export function atualizarTimer(seg) {
    els.timer.textContent = formatarRelogio(seg);
}

export function setStatus(texto, estado) {
    els.status.textContent = texto;
    els.status.dataset.estado = estado || "";
    els.pista.classList.toggle("rodando", estado === "rodando");
}

export function setVelocidade(v) {
    velocidadeAtual = v;
    els.velBadge.textContent = `${v}x`;
    els.pista.style.setProperty("--pista-vel", `${(1.4 / v).toFixed(2)}s`);

    document.querySelectorAll(".btn-velocidade").forEach(btn => {
        btn.classList.toggle("ativo", btn.id === `btn${v}x`);
    });
}

// 42 min · 1 h 05 min · 686 h 03 min
export function formatarMinutos(min) {
    const m = Math.max(0, Math.round(Number(min) || 0));
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

/* ---------- tipo de vaga e tarifa ---------- */

// R$ 1.234,56 (com separador de milhar); espaço comum no lugar do
// espaço não separável para sair igual na tela e no PDF.
const brl = v => Number(v || 0)
    .toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    .replace(/\u00a0/g, " ");

// "6 · PCD"
export function rotuloVaga(vaga) {
    if (!vaga) return "—";
    const tipo = vaga.tipo?.descricao;
    return tipo ? `${vaga.numero} · ${tipo}` : String(vaga.numero);
}

// "R$ 6,00/h" ou "Isenta" (tarifa zero: PCD e Idoso)
export function tarifaVaga(vaga) {
    const vh = vaga?.tipo?.valor_hora;
    if (vh === null || vh === undefined) return "—";
    return Number(vh) === 0 ? "Isenta" : `${brl(vh)}/h`;
}

// Valor cobrado; quando a vaga é isenta, deixa claro o motivo do R$ 0,00
export function textoValor(r) {
    if (r.valor_cobrado === null || r.valor_cobrado === undefined) return "—";
    const vh = r.vaga?.tipo?.valor_hora;
    if (Number(r.valor_cobrado) === 0 && vh !== null && vh !== undefined && Number(vh) === 0) {
        return `${brl(0)} (isenta ${r.vaga.tipo.descricao})`;
    }
    return brl(r.valor_cobrado);
}

// Escreve o tipo de cada vaga no mapa e monta a legenda de tarifas.
// Os dados vêm do banco (vaga JOIN tipo_vaga), não ficam fixos no HTML.
export function rotularVagas(vagas) {
    const tipos = new Map();

    vagas.forEach(v => {
        const el = getVaga(v.numero);
        if (!el || !v.tipo) return;

        const tag = el.querySelector(".vaga-tipo") || document.createElement("span");
        tag.className = `vaga-tipo tipo-${v.tipo.descricao.toLowerCase()}`;
        tag.textContent = v.tipo.descricao;
        el.appendChild(tag);
        el.title = `Vaga ${v.numero} · ${v.tipo.descricao} · ${tarifaVaga(v)}`;

        const t = tipos.get(v.tipo.descricao) || { tipo: v.tipo, numeros: [] };
        t.numeros.push(v.numero);
        tipos.set(v.tipo.descricao, t);
    });

    const legenda = $("legendaTarifas");
    if (!legenda) return;

    legenda.innerHTML = [...tipos.values()].map(({ tipo, numeros }) => `
        <span class="tarifa-item">
            <i class="vaga-tipo tipo-${tipo.descricao.toLowerCase()}">${tipo.descricao}</i>
            ${numeros.length > 1 ? "vagas" : "vaga"} ${numeros.join(", ")} — ${tarifaVaga({ tipo })}
        </span>
    `).join("");
    legenda.classList.toggle("oculto", tipos.size === 0);
}

// Mostra um carro já estacionado (restaurado do banco), sem animação
export function mostrarEstacionado(cor, numero) {
    const vaga = getVaga(numero);
    if (!vaga || vaga.querySelector(".carro")) return;

    vaga.appendChild(criarCarro(cor));
    vaga.classList.add("ocupada");
}

/* ---------- painel ---------- */

export function setPainelAberto(aberto, email) {
    $("painelTravado").classList.toggle("oculto", aberto);
    $("conteudoDados").classList.toggle("oculto", !aberto);
    $("btnExportar").classList.toggle("oculto", !aberto);
    $("btnSair").classList.toggle("oculto", !aberto);
    $("btnAbrirLogin").classList.toggle("oculto", aberto);
    $("usuarioAdmin").textContent = aberto ? (email || "Admin") : "Visitante";
}

const dur = ms => Math.max(ms * 0.35, ms / velocidadeAtual);

function criarCarro(cor) {
    const el = document.createElement("div");
    el.className = `carro cor-${cor}`;
    return el;
}

function getVaga(numero) {
    return document.querySelector(`.vaga[data-vaga="${numero}"]`);
}

function centroY(rect) {
    return rect.top + rect.height / 2;
}

export function animarEntrada(cor, numero) {
    const vaga = getVaga(numero);
    if (!vaga) return;

    vaga.classList.add("reservada");

    const el = criarCarro(cor);
    vaga.appendChild(el);

    const mapaRect = els.mapa.getBoundingClientRect();
    const pistaRect = els.pista.getBoundingClientRect();
    const carRect = el.getBoundingClientRect();

    const y = centroY(pistaRect) - centroY(carRect);
    const xFora = mapaRect.left - carRect.left - 140;

    el.style.transform = `translate(${xFora}px, ${y}px)`;

    const anim = el.animate(
        [
            { transform: `translate(${xFora}px, ${y}px)` },
            { transform: `translate(${xFora * 0.5}px, ${y - 2}px)`, offset: 0.28 },
            { transform: `translate(0px, ${y}px)`, offset: 0.58 },
            { transform: `translate(0px, ${y}px) rotate(0deg)`, offset: 0.66 },
            { transform: `translate(0px, ${y * 0.45}px) rotate(5deg)`, offset: 0.84 },
            { transform: "translate(0px, 0px) rotate(0deg)" },
        ],
        { duration: dur(3200), easing: "cubic-bezier(0.4, 0.6, 0.3, 1)" }
    );

    anim.onfinish = () => {
        el.style.transform = "";
        vaga.classList.remove("reservada");
        vaga.classList.add("ocupada");
    };
}

export function animarSaida(numero) {
    const vaga = getVaga(numero);
    if (!vaga) return;

    const el = vaga.querySelector(".carro");

    vaga.classList.remove("ocupada");
    vaga.classList.add("saindo");
    agendar(() => vaga.classList.remove("saindo"), 700);

    if (!el) return;

    const mapaRect = els.mapa.getBoundingClientRect();
    const pistaRect = els.pista.getBoundingClientRect();
    const carRect = el.getBoundingClientRect();

    const y = centroY(pistaRect) - centroY(carRect);
    const xFora = mapaRect.right - carRect.left + 140;

    const tempoAnim = dur(2400);

    const anim = el.animate(
        [
            { transform: "translate(0px, 0px) rotate(0deg)" },
            { transform: `translate(0px, ${y * 0.5}px) rotate(-5deg)`, offset: 0.2 },
            { transform: `translate(0px, ${y}px) rotate(0deg)`, offset: 0.4 },
            { transform: `translate(${xFora * 0.5}px, ${y - 2}px)`, offset: 0.72 },
            { transform: `translate(${xFora}px, ${y}px)` },
        ],
        { duration: tempoAnim, easing: "cubic-bezier(0.5, 0.6, 0.4, 1)" }
    );

    anim.onfinish = () => el.remove();
    agendar(() => el.remove(), tempoAnim + 300);
}

export function limparCena() {
    cancelarAgendamentos();
    idsVistos.clear();

    document.querySelectorAll(".carro").forEach(el => {
        el.getAnimations?.().forEach(a => a.cancel());
        el.remove();
    });

    document.querySelectorAll(".vaga").forEach(v => {
        v.classList.remove("ocupada", "saindo", "reservada");
    });
}

export function atualizarRelatorio(regs) {
    const total = regs.length;
    const estacionados = regs.filter(r => r.status === "ESTACIONADO").length;
    const saidas = total - estacionados;

    const tempos = regs
        .filter(r => r.tempo_minutos !== null)
        .map(r => r.tempo_minutos);

    const media = tempos.length
        ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length)
        : 0;

    const faturamento = regs.reduce((soma, r) => soma + (Number(r.valor_cobrado) || 0), 0);

    els.total.textContent = total;
    els.estacionados.textContent = estacionados;
    els.saidas.textContent = saidas;
    els.tempoMedio.textContent = formatarMinutos(media);
    if (els.faturamento) els.faturamento.textContent = brl(faturamento);

    els.vazio.classList.toggle("oculto", total > 0);

    const visiveis = regs.slice(0, 50);

    els.tabela.innerHTML = visiveis.map(r => {
        const nova = !idsVistos.has(r.id);
        idsVistos.add(r.id);

        const placa = r.veiculo?.placa ?? "—";
        const cor = r.veiculo?.cor ?? "—";
        const cliente = r.veiculo?.cliente?.nome ?? "—";
        const atendente = r.funcionario?.nome ?? "—";
        const vaga = rotuloVaga(r.vaga);
        const saiu = r.status === "SAIU";
        const isenta = saiu && Number(r.valor_cobrado) === 0 && Number(r.vaga?.tipo?.valor_hora) === 0;
        const valor = r.valor_cobrado === null || r.valor_cobrado === undefined ? "—" : brl(r.valor_cobrado);

        // 4 colunas de duas linhas: cabe no painel lateral sem rolagem lateral
        // (o PDF exportado continua com uma coluna para cada dado)
        return `
            <tr class="${nova ? "linha-nova" : ""}">
                <td>
                    <strong>${placa}</strong>
                    <small class="sub-linha"><span class="cor-dot dot-${cor}"></span>${cor} · ${cliente}</small>
                </td>
                <td>
                    ${vaga}
                    <small class="sub-linha">${atendente}</small>
                </td>
                <td>
                    ${formatarHora(r.hora_entrada)} → ${saiu ? formatarHora(r.hora_saida) : "…"}
                    <small class="sub-linha">${r.tempo_minutos !== null ? formatarMinutos(r.tempo_minutos) : "no pátio"}</small>
                </td>
                <td>
                    <strong>${valor}</strong>${isenta ? ` <small class="isenta">isenta</small>` : ""}
                    <small class="sub-linha">
                        <span class="status-pill ${saiu ? "status-saiu" : "status-estacionado"}">${saiu ? "Saiu" : "Estacionado"}</span>
                    </small>
                </td>
            </tr>
        `;
    }).join("");
}

/* ---------- PDF ---------- */

function frequencia(regs, extrair) {
    if (!regs.length) return "—";

    const freq = {};
    regs.forEach(r => {
        const chave = extrair(r);
        freq[chave] = (freq[chave] || 0) + 1;
    });

    let melhor = null;
    for (const k in freq) {
        if (!melhor || freq[k] > freq[melhor]) melhor = k;
    }

    return `${melhor} (${freq[melhor]}x)`;
}

export function exportarPDF(regs, sessao, vagas) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    const total = regs.length;
    const est = regs.filter(r => r.status === "ESTACIONADO").length;
    const saidas = total - est;
    const tempos = regs.filter(r => r.tempo_minutos !== null).map(r => r.tempo_minutos);
    const media = tempos.length
        ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length)
        : 0;
    const faturamento = regs.reduce((soma, r) => soma + (Number(r.valor_cobrado) || 0), 0);

    doc.setFontSize(16);
    doc.text("ParkSim — Relatório da Simulação", 14, 18);

    doc.setFontSize(10);
    doc.text(
        `Sessão: ${sessao}   |   Gerado em: ${new Date().toLocaleString("pt-BR")}`,
        14, 26
    );

    doc.setFontSize(11);
    doc.text("Resumo (calculado sobre as movimentações da conta lidas do banco):", 14, 36);
    doc.setFontSize(10);
    doc.text(`• Entradas registradas: ${total}`, 18, 43);
    doc.text(`• Estacionados no momento: ${est}`, 18, 49);
    doc.text(`• Saídas concluídas: ${saidas}`, 18, 55);
    doc.text(`• Tempo médio de permanência: ${formatarMinutos(media)}`, 18, 61);
    doc.text(`• Faturamento total (soma de valor_cobrado): ${brl(faturamento)}`, 18, 67);
    doc.text(`• Cor mais frequente: ${frequencia(regs, r => r.veiculo?.cor ?? "—")}`, 18, 73);
    doc.text(`• Vaga mais utilizada: ${frequencia(regs, r => rotuloVaga(r.vaga))}`, 18, 79);
    doc.text(`• Atendente com mais registros: ${frequencia(regs, r => r.funcionario?.nome ?? "—")}`, 18, 85);

    // Tarifas por tipo de vaga (tabela tipo_vaga) e totais por tipo
    const porTipo = new Map();
    (vagas || []).forEach(v => {
        if (!v.tipo) return;
        const t = porTipo.get(v.tipo.descricao) || { tipo: v.tipo, numeros: [], usos: 0, saidas: 0, total: 0 };
        t.numeros.push(v.numero);
        porTipo.set(v.tipo.descricao, t);
    });
    regs.forEach(r => {
        const t = r.vaga?.tipo && porTipo.get(r.vaga.tipo.descricao);
        if (!t) return;
        t.usos++;
        if (r.status === "SAIU") t.saidas++;
        t.total += Number(r.valor_cobrado) || 0;
    });

    doc.setFontSize(11);
    doc.text("Tarifas e totais por tipo de vaga (tarifas da tabela tipo_vaga):", 14, 95);

    doc.autoTable({
        startY: 98,
        head: [["Tipo", "Vagas", "Tarifa", "Movimentações", "Saídas", "Faturamento"]],
        body: [...porTipo.values()].map(t => [
            t.tipo.descricao,
            t.numeros.join(", "),
            tarifaVaga({ tipo: t.tipo }),
            String(t.usos),
            String(t.saidas),
            brl(t.total),
        ]),
        styles: { fontSize: 8 },
    });

    const yNota = (doc.lastAutoTable?.finalY ?? 98) + 5;
    doc.setFontSize(8);
    doc.text(
        "Valor = (tempo em minutos / 60) x tarifa por hora da vaga. Vagas PCD e Idoso são isentas (tarifa R$ 0,00).",
        14, yNota
    );

    doc.autoTable({
        startY: yNota + 4,
        head: [["Placa", "Cor", "Cliente", "Atendente", "Vaga · Tipo", "Entrada", "Saída", "Tempo (min)", "Valor", "Status"]],
        body: regs.map(r => [
            r.veiculo?.placa ?? "—",
            r.veiculo?.cor ?? "—",
            r.veiculo?.cliente?.nome ?? "—",
            r.funcionario?.nome ?? "—",
            rotuloVaga(r.vaga),
            formatarHora(r.hora_entrada),
            r.hora_saida ? formatarHora(r.hora_saida) : "—",
            r.tempo_minutos !== null ? String(r.tempo_minutos) : "—",
            textoValor(r),
            r.status === "SAIU" ? "Saiu" : "Estacionado",
        ]),
        styles: { fontSize: 7 },
    });

    let yy = (doc.lastAutoTable?.finalY ?? 80) + 14;

    if (yy > 250) {
        doc.addPage();
        yy = 20;
    }

    doc.setFontSize(13);
    doc.text("Conceitos de Banco de Dados Aplicados", 14, yy);
    doc.setFontSize(9);

    const conceitos = [
        "1. Modelagem relacional: o banco (PostgreSQL/Supabase) tem 6 tabelas normalizadas — cliente, veiculo, funcionario, tipo_vaga, vaga e movimentacao — relacionadas por chaves estrangeiras (ex.: veiculo.cliente_id, movimentacao.veiculo_id/vaga_id/funcionario_id).",
        "2. INSERT (criação): ao entrar um veículo novo na simulação, o site faz um INSERT em 'veiculo' (se a placa ainda não existir) e um INSERT em 'movimentacao' com hora_entrada = now() e status 'ESTACIONADO'.",
        "3. UPDATE + TRIGGER (regra no banco): na saída, um UPDATE preenche hora_saida e status 'SAIU'; a TRIGGER 'trg_calcular_saida' calcula tempo_minutos e valor_cobrado automaticamente (tempo/60 x tarifa do tipo_vaga da vaga usada), sem lógica no front-end. Vagas PCD e Idoso têm tarifa R$ 0,00, por isso saem isentas.",
        "4. SELECT com JOIN (consulta): o relatório junta movimentacao, veiculo, cliente, vaga, tipo_vaga e funcionario numa única consulta (inclusive o atendente de cada entrada). Os totais deste PDF (contagens, média, soma e mais frequentes) são calculados sobre o resultado desse SELECT; as mesmas agregações em SQL (COUNT, AVG, SUM, GROUP BY) estão no script database/parksim_schema.sql.",
        "5. DELETE em cascata (ciclo de vida): ao clicar em Reiniciar, um DELETE em 'veiculo' remove apenas os veículos da conta logada e, via ON DELETE CASCADE, as movimentações associadas; recarregar a página não apaga nada, e as tabelas de cadastro (cliente, funcionario, vaga, tipo_vaga) são preservadas.",
        "6. Segurança (Auth + RLS): o login usa Supabase Auth. Pelas políticas Row Level Security, movimentações só podem ser lidas, inseridas e alteradas pela própria conta (user_id = auth.uid()), e veículos só podem ser criados e apagados por ela; as tabelas de cadastro têm leitura pública. Por isso o painel fica travado sem login e visitantes não gravam dados.",
        "7. Persistência em nuvem: durante o teste, os registros ficam salvos no Supabase e podem ser inspecionados ao vivo no Table Editor, evidenciando o banco relacional real por trás da simulação.",
    ];

    yy += 7;

    conceitos.forEach(t => {
        const lines = doc.splitTextToSize(t, 180);

        if (yy + lines.length * 5 > 285) {
            doc.addPage();
            yy = 20;
        }

        doc.text(lines, 14, yy);
        yy += lines.length * 5 + 2;
    });

    doc.save(`parksim-relatorio-sessao-${sessao}.pdf`);
}