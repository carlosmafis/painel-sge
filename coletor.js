window.__SGE_RESULTADO = null; window.__SGE_ERRO = null;
window.__SGE_P = (async () => {
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  const espera = async (f, max = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const v = f(); if (v) return v; await dorme(300); } return null; };
  const vis = e => e && e.offsetParent;
  const link = txt => [...document.querySelectorAll('a')].find(a => vis(a) && a.innerText.replace(/\s+/g, ' ').trim() === txt);
  const clica = async (txt, max) => { const a = await espera(() => link(txt), max || 15000); if (!a) throw new Error('não achei "' + txt + '"'); a.click(); await dorme(600); };
  const btn = txt => [...document.querySelectorAll('button')].find(b => vis(b) && b.innerText.trim() === txt);
  const setSel = async (name, val) => { const s = document.querySelector('select[name=' + name + ']'); if (!s) return false; jQuery(s).val(val).trigger('change'); try { jQuery(s).selectpicker('refresh'); } catch (e) {} await dorme(700); return true; };
  const opcoes = name => { const s = document.querySelector('select[name=' + name + ']'); return s ? [...s.options].filter(o => o.value).map(o => ({ v: o.value, t: o.text.trim() })) : []; };
  const mes = new Date().getMonth() + 1, bimIdx = mes <= 4 ? 0 : mes <= 7 ? 1 : mes <= 9 ? 2 : 3;
  const sel = document.getElementById('TurmaContextoId');
  if (!sel) return JSON.stringify({ conectado: false });
  const turmas = [...sel.options].map(o => ({ v: o.value, turma: o.dataset.turmadescricao, turno: o.dataset.turnodescricao, tipo: o.dataset.tipodaturmadescricao, escola: o.dataset.escoladescricao }));
  const so = null;
  const escolas = {};
  window.__SGE_PROG = 0;
  for (const tm of turmas) {
    if (so && tm.v !== so) continue;
    const T = { turma: tm.turma, turno: tm.turno, tipo: tm.tipo, componentes: [], aulasFaltantes: { total: 0 }, frequenciaPendente: [], planos: [], avaliacoesBimestreAtual: [], notasSemLancamento: [], erros: [] };
    (escolas[tm.escola] = escolas[tm.escola] || []).push(T);
    try {
      if (sel.value !== tm.v) { jQuery(sel).val(tm.v).trigger('change'); await dorme(3500); }
      // a barra da turma às vezes demora a aparecer depois da troca: espera, e se não vier troca de novo uma vez
      if (!(await espera(() => link('Conteúdo Aplicado'), 15000))) { jQuery(sel).val(tm.v).trigger('change'); await dorme(5000); }
      // a) aulas sem registro
      try {
        await clica('Conteúdo Aplicado'); await clica('Resumo de Registros', 15000);
        const box = await espera(() => { const el = [...document.querySelectorAll('*')].find(e => vis(e) && /^\s*Faltantes\s*$/.test(e.textContent)); let b = el; while (b && !/Por componente/.test(b.innerText)) b = b.parentElement; return b; }, 15000);
        const t = box.innerText, comp = {};
        (t.split('Por componente:')[1] || '').split('\n').forEach(l => { const m = /^(.+?):\s*(\d+)\s*$/.exec(l.trim()); if (m) comp[m[1]] = +m[2]; });
        T.aulasFaltantes = { total: +((/Total:\s*(\d+)/.exec(t) || [])[1] || 0) };
        T.componentes = Object.keys(comp);
      } catch (e) { T.erros.push('registro de aulas: ' + e.message); }
      // datas com aula registrada (para a frequência só contar dias em que houve aula de verdade)
      const aulas = {}, todasAulas = new Set();
      try {
        await clica('Listagem de Registros', 15000);
        await dorme(2500);
        // espera a lista carregar de verdade (com linhas), não só a tabela vazia
        const tb = await espera(() => [...document.querySelectorAll('table')].find(x => vis(x) && /Componente Curricular/.test(x.innerText) && x.tBodies[0] && x.tBodies[0].rows.length > 0 && /\d{2}\/\d{2}\/\d{4}/.test(x.tBodies[0].innerText)), 25000);
        if (!tb) throw new Error('a lista de aulas não carregou');
        let rows = [];
        if (tb) { try { const n = jQuery(tb).DataTable().rows({ page: 'all' }).nodes(); for (let i = 0; i < n.length; i++) if (n[i] && n[i].cells) rows.push(n[i]); } catch (e) {} if (!rows.length) rows = [...tb.tBodies[0].rows]; }
        for (const r of rows) {
          const tx = r.textContent.replace(/\s+/g, ' ');
          const d = (/(\d{2}\/\d{2}\/\d{4})/.exec(tx) || [])[1]; if (!d) continue;
          const c = (/Componente Curricular:\s*(.+?)(?:\s{2,}|Habilidade|Objeto|Unidade|$)/i.exec(tx) || [])[1];
          todasAulas.add(d);
          if (c) (aulas[c.trim().toUpperCase()] = aulas[c.trim().toUpperCase()] || new Set()).add(d);
        }
        T.aulasRegistradasLidas = todasAulas.size;
      } catch (e) { T.erros.push('lista de aulas: ' + e.message); }
      // b) frequência não concluída (só o cabeçalho com as datas)
      try {
        await clica('Frequência'); await clica('Diário de Classe');
        await espera(() => document.querySelector('select[name=DisciplinaId]'));
        for (const o of opcoes('DisciplinaId')) {
          await setSel('DisciplinaId', o.v);
          const ck = document.querySelector('input[name=frequenciaNaoConcluida]'); if (ck && !ck.checked) ck.click();
          const g = btn('Gerar'); if (!g) throw new Error('sem botão Gerar'); g.click();
          await dorme(1500);
          const tab = await espera(() => [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Estudante/.test(x.tHead.innerText)), 20000);
          await dorme(800);
          const dias = [];
          if (tab) {
            const r0 = [...tab.tHead.rows[0].cells], r1 = tab.tHead.rows[1] ? [...tab.tHead.rows[1].cells] : [];
            const M = { janeiro: 1, fevereiro: 2, 'março': 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 }, cols = [];
            r0.forEach(c => { const m = /^(\S+) de (\d{4})$/i.exec(c.innerText.trim()); if (m && M[m[1].toLowerCase()]) for (let i = 0; i < c.colSpan; i++) cols.push([M[m[1].toLowerCase()], m[2]]); });
            // o filtro do SGE às vezes traz dias já concluídos (verdes): só vale o dia pintado de vermelho
            const vermelho = c => { const k = /rgba?\((\d+), (\d+), (\d+)/.exec(getComputedStyle(c).backgroundColor); return !!k && +k[1] > 180 && +k[2] < 140 && +k[3] < 140; };
            cols.forEach((mc, i) => { const c = r1[i]; const d = (/(\d+)/.exec(c ? c.innerText : '') || [])[1]; if (d && vermelho(c)) dias.push(String(d).padStart(2, '0') + '/' + String(mc[0]).padStart(2, '0') + '/' + mc[1]); });
          }
          const base = aulas[o.t.toUpperCase()] && aulas[o.t.toUpperCase()].size ? aulas[o.t.toUpperCase()] : todasAulas;
          T.frequenciaPendente.push({ componente: o.t, dias: base.size ? dias.filter(x => base.has(x)) : [] });
          if (!base.size && dias.length) T.frequenciaSemConferir = true;
        }
      } catch (e) { T.erros.push('frequência: ' + e.message); }
      // c) planos
      try {
        await clica('Planejamento');
        await espera(() => document.querySelector('select[name=TipoDeRegistroPedagogicoId]'));
        for (const o of opcoes('TipoDeRegistroPedagogicoId').filter(o => /^PLANO DE (AULA|CURSO)/i.test(o.t))) {
          await setSel('TipoDeRegistroPedagogicoId', o.v); await dorme(2200);
          const p = btn('Pesquisar'); if (!p) throw new Error('sem Pesquisar'); p.click();
          await dorme(1500);
          const tb = await espera(() => [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Situa/.test(x.tHead.innerText)), 15000);
          await dorme(800);
          if (!tb) continue;
          let rows = [];
          try { const n = jQuery(tb).DataTable().rows({ page: 'all' }).nodes(); for (let i = 0; i < n.length; i++) if (n[i] && n[i].cells) rows.push(n[i]); } catch (e) {}
          if (!rows.length) rows = [...tb.tBodies[0].rows];
          for (const r of rows) { const c = [...r.cells].map(x => x.innerText.replace(/\s+/g, ' ').trim()); if (c.length > 3 && c[3]) T.planos.push({ tipo: o.t, componente: c[1], periodo: c[2], situacao: c[3] }); }
        }
      } catch (e) { T.erros.push('planos: ' + e.message); }
      // d) avaliações do bimestre atual
      try {
        await clica('Avaliação'); await clica('Cadastro');
        await espera(() => document.querySelector('select[name=BimestreIndex]'));
        for (const o of opcoes('GradeEscolarIdIndex')) {
          await setSel('BimestreIndex', String(bimIdx)); await setSel('GradeEscolarIdIndex', o.v); await dorme(3500);
          const t = [...document.querySelectorAll('table')].find(x => vis(x) && /Descri/.test(x.innerText));
          T.avaliacoesBimestreAtual.push({ componente: o.t, quantidade: t ? [...t.tBodies[0].rows].filter(r => !/^\s*Total/.test(r.innerText) && r.cells.length > 2).length : 0 });
        }
      } catch (e) { T.erros.push('avaliações: ' + e.message); }
      // e) notas sem lançamento (conta células vermelhas)
      try {
        for (const comp of (T.componentes.length ? T.componentes : [])) {
          await clica('Notas'); await clica(comp);
          await dorme(1500);
          const t = await espera(() => [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Bim/.test(x.tHead.innerText)), 15000);
          await dorme(1200);
          if (!t) continue;
          const h = [...t.tHead.rows[0].cells].map(c => c.innerText.replace(/\s+/g, ' ').trim()), o = {};
          [...t.tBodies[0].rows].forEach(r => [...r.cells].forEach((c, i) => { const m = /^(\d)º ?Bim/.exec(h[i] || ''); if (!m) return; const k = /rgba?\((\d+), (\d+), (\d+)/.exec(getComputedStyle(c).backgroundColor); if (k && +k[1] > 200 && +k[2] < 190 && +k[3] < 190) o[m[1]] = (o[m[1]] || 0) + 1; }));
          for (const [b, q] of Object.entries(o)) T.notasSemLancamento.push({ componente: comp, bimestre: +b, alunos: q });
        }
      } catch (e) { T.erros.push('notas: ' + e.message); }
    } catch (e) { T.erros.push(e.message); }
    window.__SGE_PROG++;
  }
  // resumo enxuto dos planos: os com problema + o último de cada componente (o servidor só precisa disso)
  const fimDe = p => { const m = /a (\d{1,2})\/(\d{1,2})/.exec(p.periodo || ''); return m ? +m[2] * 100 + +m[1] : 0; };
  for (const lista of Object.values(escolas)) for (const T of lista) {
    const fica = [], grupos = {};
    for (const p of T.planos) { if (/reprovado|não enviado/i.test(p.situacao)) fica.push(p); (grupos[p.tipo + '|' + p.componente] = grupos[p.tipo + '|' + p.componente] || []).push(p); }
    for (const g of Object.values(grupos)) { const q = g.filter(p => /quinzena/i.test(p.periodo)); if (q.length) { const u = q.reduce((m, p) => (fimDe(p) > fimDe(m) ? p : m)); if (!fica.includes(u)) fica.push(u); } else for (const p of g) if (!fica.includes(p)) fica.push(p); }
    T.planosTotal = T.planos.length; T.planos = fica;
  }
  window.__SGE_RESULTADO = { geradoEm: new Date().toISOString(), conectado: true, erro: null, escolas: Object.entries(escolas).map(([escola, turmas]) => ({ escola, turmas })) };
  return 'ok';
})().catch(e => (window.__SGE_ERRO = e.message));
'iniciado';
