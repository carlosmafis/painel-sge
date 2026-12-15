// Regras do painel (as mesmas do escritório do Carlos): o que conta como pendência e as aulas do dia.
const MIN = 60e3, HORA = 60 * MIN;
const corta = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

const dataBR = (t, anoPadrao) => {   // "07/02/2026" ou "07/02" -> ms
  const m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/.exec(t || "");
  return m ? Date.UTC(+(m[3] || anoPadrao), +m[2] - 1, +m[1], 15) : NaN;
};
const curto = t => String(t || "").replace(/^(COL[ÉE]GIO|ESCOLA) ESTADUAL\s+/i, "").toLowerCase().split(/\s+/)
  .map((w, i) => (i && /^(de|da|do|das|dos|e)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
function bimestreAtual(agora) {   // calendário aproximado da rede estadual
  const mes = new Date(agora).getUTCMonth() + 1;
  return mes <= 4 ? 1 : mes <= 7 ? 2 : mes <= 9 ? 3 : 4;
}

function pendenciasTurma(t, agora) {
  const p = [], hoje = agora, ano = new Date(agora).getUTCFullYear(), bim = bimestreAtual(agora);
  const fa = t.aulasFaltantes && Number(t.aulasFaltantes.total) || 0;
  if (fa > 0) p.push(fa + (fa === 1 ? " aula sem registro" : " aulas sem registro"));
  const dias = [];
  for (const f of t.frequenciaPendente || []) for (const d of f.dias || []) { const ms0 = dataBR(d, ano); if (ms0 <= hoje && !dias.includes(d.slice(0, 5))) dias.push(d.slice(0, 5)); }
  if (dias.length) p.push(dias.length + (dias.length === 1 ? " dia" : " dias") + " sem frequência (" + dias.slice(0, 4).join(", ") + (dias.length > 4 ? "…" : "") + ")");
  const planos = t.planos || [];
  for (const pl of planos) if (/reprovado|não enviado|nao enviado/i.test(pl.situacao || "")) p.push("plano " + (pl.situacao || "").toLowerCase() + ": " + corta((pl.componente || "") + " · " + (pl.periodo || ""), 60));
  const quinz = planos.filter(pl => /quinzena/i.test(pl.periodo || ""));
  for (const comp of new Set(quinz.map(pl => pl.componente))) {
    const fim = Math.max(...quinz.filter(pl => pl.componente === comp).map(pl => dataBR((/a (\d{1,2}\/\d{1,2}(?:\/\d{4})?)/.exec(pl.periodo) || [])[1], ano)).filter(x => !isNaN(x)));
    if (isFinite(fim) && hoje > fim + 24 * HORA) p.push("plano da quinzena atual faltando (" + comp + ")");
  }
  for (const n of t.notasSemLancamento || []) if (Number(n.bimestre) === bim && n.alunos > 0) p.push(n.alunos + " sem nota no " + bim + "º bim (" + n.componente + ")");
  for (const a of t.avaliacoesBimestreAtual || []) if (!a.quantidade) p.push("sem avaliação cadastrada no " + bim + "º bim (" + a.componente + ")");
  for (const e of t.erros || []) p.push("não consegui ler: " + corta(e, 60));
  return p;
}

const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
function agendaDoDia(agenda, agora) {
  if (!Array.isArray(agenda) || !agenda.length) return null;
  const local = ms0 => new Date(ms0 - 3 * HORA);   // Araguaína (UTC-3)
  const isoDe = dt => dt.toISOString().slice(0, 10);
  // dia letivo = algum plano quinzenal cobre a data (assim férias e recesso não mostram aula)
  const quinz = agenda.flatMap(t => t.quinzenas || []);
  for (let k = 0; k < 8; k++) {
    const dia = local(agora + k * 24 * HORA), wd = dia.getUTCDay(), hojeIso = isoDe(dia);
    const aulas = [];
    if (quinz.length && !quinz.some(q => q.ini <= hojeIso && hojeIso <= q.fim)) continue;
    for (const t of agenda) {
      const rot = String(t.turma || "").split("/")[0];
      for (const h of (t.horario || []).filter(x => x.dia === wd)) {
        const q = (t.quinzenas || []).find(x => x.componente === h.componente && x.ini <= hojeIso && hojeIso <= x.fim);
        let conteudo = null, aula = null;
        if (q && q.topicos.length) {
          const seq = [];
          for (let dt = new Date(q.ini + "T12:00:00Z"); isoDe(dt) <= q.fim; dt = new Date(dt.getTime() + 24 * HORA))
            for (const s of (t.horario || []).filter(x => x.dia === dt.getUTCDay() && x.componente === h.componente).sort((a, b) => a.ini.localeCompare(b.ini))) seq.push(isoDe(dt) + " " + s.ini);
          const i = Math.max(0, seq.indexOf(hojeIso + " " + h.ini));
          conteudo = q.topicos[Math.min(q.topicos.length - 1, Math.floor(i * q.topicos.length / Math.max(1, seq.length)))];
          aula = (i + 1) + " de " + seq.length + " · " + (q.periodo.split("[")[0] || "").trim();
        }
        aulas.push({ hora: h.ini, fim: h.fim, turma: rot, escola: curto(t.escola), componente: h.componente, conteudo, aula });
      }
    }
    if (aulas.length) {
      aulas.sort((a, b) => a.hora.localeCompare(b.hora) || a.turma.localeCompare(b.turma));
      const data = DIAS_SEMANA[wd] + " " + hojeIso.slice(8, 10) + "/" + hojeIso.slice(5, 7);
      return { rotulo: k === 0 ? "Hoje · " + data : k === 1 ? "Amanhã · " + data : "Próximo dia com aula · " + data, aulas };
    }
  }
  return null;
}


export { pendenciasTurma, agendaDoDia, curto, bimestreAtual };
