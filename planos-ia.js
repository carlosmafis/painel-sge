// PLANOS PARA A IA (só leitura): para cada turma e componente do professor, junta o que a IA precisa para escrever
// o plano quinzenal que falta: o plano de curso (semestral) vigente, os últimos planos quinzenais (para seguir a
// sequência e o estilo) e os períodos que ainda não têm plano (o próprio formulário "Adicionar" só oferece esses).
// Nada é salvo. Sem dados de aluno.
window.__PLANOS_IA = null;
window.__PLANOS_IA_P = (async () => {
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  const espera = async (f, max = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const v = f(); if (v) return v; await dorme(300); } return null; };
  const vis = e => e && e.offsetParent;
  const link = txt => [...document.querySelectorAll('a')].find(a => vis(a) && a.innerText.replace(/\s+/g, ' ').trim() === txt);
  const clica = async txt => { const a = await espera(() => link(txt), 15000); if (!a) throw new Error('não achei "' + txt + '"'); a.click(); await dorme(800); };
  const btn = re => [...document.querySelectorAll('button,a.btn,a')].find(b => vis(b) && re.test(b.innerText.replace(/\s+/g, ' ').trim()));
  const limpa = t => String(t || '').replace(/[ \t]+/g, ' ').trim();
  const rot = el => { const g = el.closest('.form-group,[class*=col-]'); const l = (el.id && document.querySelector('label[for="' + el.id + '"]')) || (g && g.querySelector('label')); return limpa(l ? l.innerText : ''); };
  const linhas = tb => { let rows = []; try { const n = jQuery(tb).DataTable().rows({ page: 'all' }).nodes(); for (let i = 0; i < n.length; i++) if (n[i] && n[i].cells) rows.push(n[i]); } catch (e) {} return rows.length ? rows : [...tb.tBodies[0].rows]; };
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const PROF = String(window.__PROF || '').toUpperCase();
  const agora = new Date(), hoje = new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(0, 10);
  const ate = new Date(agora.getTime() + 16 * 864e5).toISOString().slice(0, 10);
  const semestre = Number(hoje.slice(5, 7)) <= 6 ? /Primeiro/i : /Segundo/i;
  const br2iso = (d, m, a) => a + '-' + m + '-' + d;
  const abrirLista = async (tipoRe) => {
    for (let k = 0; k < 3; k++) {
      await clica('Planejamento'); await dorme(3000 + k * 1500);
      const s = await espera(() => document.querySelector('select[name=TipoDeRegistroPedagogicoId]'), 15000);
      const o = s && [...s.options].find(x => tipoRe.test(x.text.trim()));
      if (!o) return null;
      jQuery(s).val(o.value).trigger('change'); try { jQuery(s).selectpicker('refresh'); } catch (e) {} await dorme(2500);
      const b = await espera(() => btn(/^Pesquisar$/), 10000); if (b) b.click();
      await dorme(2000);
      const t = await espera(() => { const t = [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Situa/.test(x.tHead.innerText)); return t && t.tBodies[0] ? t : null; }, 30000);
      if (t) { await dorme(1000); return t; }
    }
    throw new Error('a lista de planos não carregou');
  };
  // lê a tela de edição aberta: cada campo pelo rótulo (os dois "Outros" viram objetivos e conteúdos)
  const lerTela = () => {
    const f = {};
    let outros = 0;
    for (const el of document.querySelectorAll('.modal form textarea, .modal textarea, form textarea')) {
      if (el.name === 'MaterialApoioDescricao') continue;
      const r = rot(el);
      if (/^Outros$/i.test(r)) f[outros++ === 0 ? 'objetivos' : 'conteudos'] = el.value.trim();
      else if (r) f[r] = el.value.trim();
    }
    for (const s of document.querySelectorAll('form select[multiple]')) { const r = rot(s); if (r && s.selectedOptions.length) f[r + ' (marcadas)'] = [...s.selectedOptions].map(o => limpa(o.text)).slice(0, 30); }
    return f;
  };
  const abrirEdicao = async (tb, row) => {
    try { jQuery(tb).DataTable().row(row).show().draw(false); await dorme(800); } catch (e) {}
    [...row.querySelectorAll('a,button')].find(a => /editar/i.test(a.title || a.getAttribute('data-original-title') || '')).click();
    await espera(() => [...document.querySelectorAll('form textarea')].some(el => el.value && el.value.trim().length > 10), 20000);
    await dorme(800);
    const f = lerTela();
    const v = btn(/^Voltar$/); if (v) v.click(); await dorme(1500);
    return f;
  };
  const sel = document.getElementById('TurmaContextoId');
  const turmas = [...sel.options].map(o => ({ v: o.value, turma: o.dataset.turmadescricao, tipo: o.dataset.tipodaturmadescricao }));
  const saida = [], avisos = [];
  for (const tm of turmas) {
    if (tm.tipo !== 'Escolarização') continue;
    const rotulo = String(tm.turma).split('/')[0];
    try {
      if (sel.value !== tm.v) { jQuery(sel).val(tm.v).trigger('change'); await dorme(3500); }
      // horário: aulas por semana de cada componente do professor
      await clica('Horário de Aula');
      await espera(() => [...document.querySelectorAll('table')].some(t => vis(t) && /\d{2}:\d{2}\s*às/.test(t.innerText)), 15000);
      let dia = -1; const porComp = {};
      for (const r of document.querySelectorAll('table tr')) {
        if (!vis(r)) continue;
        const c = [...r.cells].map(x => limpa(x.innerText));
        const d = DIAS.findIndex(n => c.length && c.join(' ').toLowerCase().startsWith(n));
        if (d >= 0 && !c.some(x => /\d{2}:\d{2}/.test(x))) { dia = d; continue; }
        const i = c.findIndex(x => /^\d{2}:\d{2}\s*às\s*\d{2}:\d{2}$/.test(x));
        if (i < 0 || dia < 0) continue;
        if (PROF && !c.slice(i + 1).join(' ').toUpperCase().includes(PROF)) continue;
        porComp[c[i + 1]] = (porComp[c[i + 1]] || 0) + 1;
      }
      // períodos sem plano: o formulário só oferece esses
      await abrirLista(/^PLANO DE AULA$/i);
      btn(/^Adicionar$/).click(); await dorme(3500);
      const comp = await espera(() => document.querySelector('.modal select[name=GradeEscolarId]'), 15000);
      const faltando = {};
      for (const o of comp ? [...comp.options].filter(x => x.value) : []) {
        jQuery(comp).val(o.value).trigger('change'); await dorme(2500);
        const per = document.querySelector('.modal select[name=Periodicidade]');
        const q = [...per.options].find(x => x.text.trim() === 'Quinzenal');
        if (q) { jQuery(per).val(q.value).trigger('change'); await dorme(3000); }
        const p = document.querySelector('.modal select[name=Periodo]');
        faltando[limpa(o.text)] = p ? [...p.options].map(x => limpa(x.text)).filter(Boolean).map(t => { const m = /\[(\d{2})\/(\d{2}) a (\d{2})\/(\d{2}) de (\d{4})/.exec(t); return { texto: t, ini: m ? br2iso(m[1], m[2], m[5]) : '', fim: m ? br2iso(m[3], m[4], m[5]) : '' }; }) : [];
      }
      const fechar = [...document.querySelectorAll('.modal button')].find(b => vis(b) && /Voltar|Fechar/i.test(b.innerText) || vis(b) && b.innerText.trim() === '×');
      if (fechar) fechar.click(); await dorme(1200);
      for (const [cp, lista] of Object.entries(faltando)) {
        // a quinzena de agora e a próxima (no teste: a primeira que estiver faltando, de uma turma só, só para a prévia)
        const alvo = window.__IA_TESTE ? (saida.length ? [] : lista.filter(p => p.ini).slice(0, 1)) : lista.filter(p => p.ini && p.ini <= ate && p.fim >= hoje);
        if (!alvo.length) continue;
        if (PROF && !porComp[cp]) continue;   // componente que não é do professor nesta turma
        // plano de curso do semestre
        const tc = await abrirLista(/PLANO DE CURSO/i);
        const rc = tc && linhas(tc).find(r => r.cells.length > 3 && limpa(r.cells[1].innerText) === cp && semestre.test(r.cells[2].innerText));
        const curso = rc ? await abrirEdicao(tc, rc) : null;
        if (!curso) { avisos.push(rotulo + ' · ' + cp + ': sem plano de curso deste semestre'); continue; }
        // os dois últimos quinzenais (sequência e estilo)
        const ta = await abrirLista(/^PLANO DE AULA$/i);
        const doComp = ta ? linhas(ta).filter(r => r.cells.length > 3 && limpa(r.cells[1].innerText) === cp) : [];
        const ordem = doComp.map(r => ({ r, p: limpa(r.cells[2].innerText) })).map(x => { const m = /\[(\d{2})\/(\d{2}) a .*?de (\d{4})/.exec(x.p); return { ...x, ini: m ? br2iso(m[1], m[2], m[3]) : '' }; }).filter(x => x.ini && x.ini < alvo[0].ini).sort((a, b) => a.ini.localeCompare(b.ini));
        const anteriores = [];
        for (const x of ordem.slice(-2)) {
          const t2 = await abrirLista(/^PLANO DE AULA$/i);
          const r2 = linhas(t2).find(r => r.cells.length > 3 && limpa(r.cells[1].innerText) === cp && limpa(r.cells[2].innerText) === x.p);
          if (r2) anteriores.push({ periodo: x.p, ...(await abrirEdicao(t2, r2)) });
        }
        saida.push({ turma: rotulo, turmaV: tm.v, componente: cp, aulasPorSemana: porComp[cp] || 0, curso, anteriores, faltando: alvo });
      }
    } catch (e) { avisos.push(rotulo + ': ' + String(e.message).slice(0, 100)); }
  }
  try { await clica('Planejamento'); } catch (e) {}
  window.__PLANOS_IA = { itens: saida, avisos };
})().catch(e => (window.__PLANOS_IA = { itens: [], avisos: ['erro: ' + e.message] }));
'iniciado';
