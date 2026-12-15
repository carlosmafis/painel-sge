// PREPARAR (só leitura): aulas que já passaram, estão sem registro e têm plano quinzenal. Para cada uma, monta o
// registro como o professor faria: conteúdo da vez (tópicos do plano distribuídos pelas aulas da quinzena),
// habilidades marcadas no plano e o horário da aula. Nada é salvo aqui.
window.__PREP = null;
window.__PREP_P = (async () => {
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  const espera = async (f, max = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const v = f(); if (v) return v; await dorme(300); } return null; };
  const vis = e => e && e.offsetParent;
  const link = txt => [...document.querySelectorAll('a')].find(a => vis(a) && a.innerText.replace(/\s+/g, ' ').trim() === txt);
  const clica = async txt => { const a = await espera(() => link(txt), 15000); if (!a) throw new Error('não achei "' + txt + '"'); a.click(); await dorme(800); };
  const btn = txt => [...document.querySelectorAll('button,a.btn')].find(b => vis(b) && b.innerText.replace(/\s+/g, ' ').trim() === txt);
  const limpa = t => String(t || '').replace(/[ \t]+/g, ' ').trim();
  const rot = el => { const g = el.closest('.form-group,[class*=col-]'); const l = (el.id && document.querySelector('label[for="' + el.id + '"]')) || (g && g.querySelector('label')); return limpa(l ? l.innerText : ''); };
  const linhas = tb => { let rows = []; try { const n = jQuery(tb).DataTable().rows({ page: 'all' }).nodes(); for (let i = 0; i < n.length; i++) if (n[i] && n[i].cells) rows.push(n[i]); } catch (e) {} return rows.length ? rows : [...tb.tBodies[0].rows]; };
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const PROF = String(window.__PROF || '').toUpperCase();
  const JANELA = Number(window.__JANELA_DIAS || 21);
  // abre a lista de planos quinzenais (refaz tudo se a tela não carregar)
  const abrirPlanos = async () => {
    for (let k = 0; k < 3; k++) {
      await clica('Planejamento'); await dorme(3000 + k * 2000);
      const s = await espera(() => document.querySelector('select[name=TipoDeRegistroPedagogicoId]'), 15000);
      const o = s && [...s.options].find(x => /^PLANO DE AULA$/i.test(x.text.trim()));
      if (!o) return null;
      jQuery(s).val(o.value).trigger('change'); try { jQuery(s).selectpicker('refresh'); } catch (e) {} await dorme(2500);
      const b = await espera(() => btn('Pesquisar'), 10000); if (b) b.click();
      await dorme(2000);
      const t = await espera(() => { const t = [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Situa/.test(x.tHead.innerText)); return t && linhas(t).length ? t : null; }, 30000);
      if (t) { await dorme(800); return t; }
    }
    throw new Error('a lista de planos não carregou');
  };
  const agora = new Date(), hojeIso = new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(0, 10), horaAgora = new Date(agora.getTime() - 3 * 3600e3).toISOString().slice(11, 16);
  const desde = new Date(agora.getTime() - JANELA * 864e5).toISOString().slice(0, 10);
  const br2iso = (s, ano) => { const m = /(\d{2})\/(\d{2})(?:\/(\d{4}))?/.exec(s || ''); return m ? (m[3] || ano) + '-' + m[2] + '-' + m[1] : ''; };
  const sel = document.getElementById('TurmaContextoId');
  const turmas = [...sel.options].map(o => ({ v: o.value, turma: o.dataset.turmadescricao, tipo: o.dataset.tipodaturmadescricao }));
  const itens = [], avisos = [], diag = [];
  for (const tm of turmas) {
    if (tm.tipo !== 'Escolarização') continue;
    const rotulo = String(tm.turma).split('/')[0];
    try {
      if (sel.value !== tm.v) { jQuery(sel).val(tm.v).trigger('change'); await dorme(3500); }
      if (!(await espera(() => link('Conteúdo Aplicado'), 15000))) { jQuery(sel).val(tm.v).trigger('change'); await dorme(5000); }
      // planos quinzenais que cobrem a janela
      const tb = await abrirPlanos();
      if (!tb) continue;
      const ano = hojeIso.slice(0, 4);
      const planos = linhas(tb).filter(r => r.cells.length > 3).map(r => { const per = limpa(r.cells[2].innerText); const m = /\[(\d{2}\/\d{2}) a (\d{2}\/\d{2})(?: de (\d{4}))?/.exec(per); return { comp: limpa(r.cells[1].innerText), periodo: per, ini: m ? br2iso(m[1], m[3] || ano) : '', fim: m ? br2iso(m[2], m[3] || ano) : '' }; })
        .filter(p => p.ini && p.fim >= desde && p.ini <= hojeIso);
      if (!planos.length) continue;
      // conteúdo e habilidades de cada plano (tela de edição, sai sem salvar)
      for (const p of planos) {
        const tb2 = await abrirPlanos();
        const row = linhas(tb2).find(r => r.cells.length > 3 && limpa(r.cells[1].innerText) === p.comp && limpa(r.cells[2].innerText) === p.periodo);
        if (!row) throw new Error('não achei o plano ' + p.comp + ' na lista');
        try { jQuery(tb2).DataTable().row(row).show().draw(false); await dorme(800); } catch (e) {}
        [...row.querySelectorAll('a,button')].find(a => /editar/i.test(a.title || a.getAttribute('data-original-title') || '')).click();
        await espera(() => [...document.querySelectorAll('form textarea')].some(el => el.value && el.value.trim().length > 20), 20000);
        await dorme(800);
        const hab = [...document.querySelectorAll('form select[multiple]')].find(x => /HABILIDADES/i.test(rot(x)));
        p.habilidades = hab ? [...hab.selectedOptions].map(x => (/(EM\d{2}[A-Z]{2,4}\d{3}|EF\d{2}[A-Z]{2}\d{2})/.exec(x.text) || [])[1]).filter(Boolean) : [];
        const outros = [...document.querySelectorAll('form textarea')].filter(t => /^Outros/i.test(rot(t)));
        p.topicos = ((outros[1] || outros[0] || { value: '' }).value).split('\n').map(l => l.replace(/^[\s•\-–*]+/, '').trim()).filter(l => l.length > 3);
      }
      // horário da turma (aulas do professor)
      await clica('Horário de Aula');
      await espera(() => [...document.querySelectorAll('table')].some(t => vis(t) && /\d{2}:\d{2}\s*às/.test(t.innerText)), 15000);
      let dia = -1; const grade = [];
      for (const r of document.querySelectorAll('table tr')) {
        if (!vis(r)) continue;
        const c = [...r.cells].map(x => limpa(x.innerText));
        const d = DIAS.findIndex(n => c.length && c.join(' ').toLowerCase().startsWith(n));
        if (d >= 0 && !c.some(x => /\d{2}:\d{2}/.test(x))) { dia = d; continue; }
        const i = c.findIndex(x => /^\d{2}:\d{2}\s*às\s*\d{2}:\d{2}$/.test(x));
        if (i < 0 || dia < 0) continue;
        if (PROF && !c.slice(i + 1).join(' ').toUpperCase().includes(PROF)) continue;
        grade.push({ dia, ini: c[i].slice(0, 5), comp: c[i + 1] });
      }
      // aulas já registradas (data + hora + componente)
      await clica('Conteúdo Aplicado'); await dorme(3000);
      await clica('Listagem de Registros');
      const tl = await espera(() => [...document.querySelectorAll('table')].find(x => vis(x) && /Componente Curricular/.test(x.innerText) && x.tBodies[0] && /\d{2}\/\d{2}\/\d{4}/.test(x.tBodies[0].innerText)), 25000);
      const feitas = new Set();
      if (tl) for (const r of linhas(tl)) { const t = limpa(r.textContent); const d = /(\d{2}\/\d{2}\/\d{4})/.exec(t), h = /(\d{2}:\d{2})\s*às/.exec(t), c = /Componente Curricular:\s*(.+?)(?:\s{2,}|Objeto|OBJETO|Habilidade|HABILIDADE|$)/.exec(t); if (d && h) feitas.add(br2iso(d[1]) + ' ' + h[1] + ' ' + (c ? limpa(c[1]).toUpperCase() : '')); }
      const jaFeita = (iso, ini, comp) => [...feitas].some(f => f.startsWith(iso + ' ' + ini) && (f.endsWith(' ') || f.includes(comp.toUpperCase())));
      diag.push(rotulo + ' | planos: ' + planos.map(p => p.comp + ' ' + p.ini + '..' + p.fim + ' (' + (p.topicos || []).length + ' tóp.)').join('; ') + ' | grade: ' + grade.map(g => g.dia + ' ' + g.ini + ' ' + g.comp).join(', ') + ' | feitas ' + feitas.size + ': ' + [...feitas].filter(f => f >= desde).sort().slice(-6).join(', ') + ' | prof ' + (PROF ? 'sim' : 'não') + ' | hora ' + horaAgora);
      // aulas que já passaram, sem registro, cobertas pelo plano
      for (const p of planos) {
        if (!p.topicos || !p.topicos.length) { avisos.push(rotulo + ' · ' + p.comp + ': plano sem lista de conteúdos'); continue; }
        const seq = [];
        for (let t = new Date(p.ini + 'T12:00:00Z'); t.toISOString().slice(0, 10) <= p.fim; t = new Date(t.getTime() + 864e5))
          for (const g of grade.filter(g => g.comp === p.comp && g.dia === t.getUTCDay()).sort((a, b) => a.ini.localeCompare(b.ini))) seq.push({ iso: t.toISOString().slice(0, 10), ini: g.ini });
        seq.forEach((a, i) => {
          if (a.iso < desde || a.iso > hojeIso) return;   // inclui as aulas de hoje, mesmo as da noite (o robô roda às 18h)
          if (jaFeita(a.iso, a.ini, p.comp)) return;
          const conteudo = p.topicos[Math.min(p.topicos.length - 1, Math.floor(i * p.topicos.length / seq.length))];
          itens.push({ turma: rotulo, data: a.iso.split('-').reverse().join('/'), horario: a.ini, componente: p.comp, conteudo, habilidades: p.habilidades, quinzena: p.periodo.split('[')[0].trim(), aula: (i + 1) + ' de ' + seq.length });
        });
      }
    } catch (e) { avisos.push(rotulo + ': não consegui preparar (' + String(e.message).slice(0, 80) + ')'); }
  }
  try { await clica('Planejamento'); } catch (e) {}
  window.__PREP = { itens, avisos: [...new Set(avisos)], diag };
})().catch(e => (window.__PREP = { itens: [], avisos: ['erro: ' + e.message] }));
'iniciado';
