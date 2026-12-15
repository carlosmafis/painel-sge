// AULAS DE HOJE (só leitura): horário do Carlos em cada turma + tópicos dos planos quinzenais que cobrem hoje e os
// próximos dias (lidos pela tela de edição, saindo sem salvar). O escritório calcula as aulas do dia com isso.
window.__HOJE = null;
window.__HOJE_P = (async () => {
  const dorme = ms => new Promise(r => setTimeout(r, ms));
  const espera = async (f, max = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const v = f(); if (v) return v; await dorme(300); } return null; };
  const vis = e => e && e.offsetParent;
  const link = txt => [...document.querySelectorAll('a')].find(a => vis(a) && a.innerText.replace(/\s+/g, ' ').trim() === txt);
  const clica = async txt => { const a = await espera(() => link(txt), 8000); if (!a) throw new Error('não achei "' + txt + '"'); a.click(); await dorme(800); };
  const btn = txt => [...document.querySelectorAll('button,a.btn')].find(b => vis(b) && b.innerText.replace(/\s+/g, ' ').trim() === txt);
  const limpa = t => String(t || '').replace(/[ \t]+/g, ' ').trim();
  const rotuloDe = el => { const g = el.closest('.form-group,[class*=col-]'); const l = (el.id && document.querySelector('label[for="' + el.id + '"]')) || (g && g.querySelector('label')); return limpa(l ? l.innerText : ''); };
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const dataBR = (s, ano) => { const m = /(\d{2})\/(\d{2})(?:\/(\d{4}))?/.exec(s || ''); return m ? (m[3] || ano) + '-' + m[2] + '-' + m[1] : null; };
  const sel = document.getElementById('TurmaContextoId');
  const turmas = [...sel.options].map(o => ({ v: o.value, turma: o.dataset.turmadescricao, tipo: o.dataset.tipodaturmadescricao, escola: o.dataset.escoladescricao }));
  const hoje = new Date(), limite = new Date(hoje); limite.setDate(limite.getDate() + 16);
  const iso = d => d.toISOString().slice(0, 10);
  const out = [];
  for (const tm of turmas) {
    const T = { turma: tm.turma, escola: tm.escola, tipo: tm.tipo, horario: [], quinzenas: [], erros: [] };
    out.push(T);
    try {
      if (sel.value !== tm.v) { jQuery(sel).val(tm.v).trigger('change'); await dorme(3500); }
      // horário: linhas "18:50 às 19:40 | MATEMÁTICA | CARLOS ADRIANO ..." agrupadas por dia
      await clica('Horário de Aula');
      await espera(() => [...document.querySelectorAll('table')].some(t => vis(t) && /\d{2}:\d{2}\s*às/.test(t.innerText)), 15000);
      let dia = -1;
      for (const r of document.querySelectorAll('table tr')) {
        if (!vis(r)) continue;
        const c = [...r.cells].map(x => limpa(x.innerText));
        const d = DIAS.findIndex(n => c.length && c.join(' ').toLowerCase().startsWith(n));
        if (d >= 0 && !c.some(x => /\d{2}:\d{2}/.test(x))) { dia = d; continue; }
        const i = c.findIndex(x => /^\d{2}:\d{2}\s*às\s*\d{2}:\d{2}$/.test(x));
        if (i < 0 || dia < 0) continue;
        const [ini, fim] = c[i].split(/\s*às\s*/);
        // guarda todas as aulas com o(s) professor(es); no fim fica só quem é o professor logado
        T.horario.push({ dia, ini, fim, componente: c[i + 1], prof: (c[i + 2] || '').toUpperCase() });
      }
      // planos quinzenais que cobrem hoje e os próximos dias
      if (tm.tipo === 'Escolarização') {
        await clica('Planejamento');
        const s = await espera(() => document.querySelector('select[name=TipoDeRegistroPedagogicoId]'));
        const o = s && [...s.options].find(x => /^PLANO DE AULA$/i.test(x.text.trim()));
        if (o) {
          jQuery(s).val(o.value).trigger('change'); await dorme(2500);
          (await espera(() => btn('Pesquisar'), 10000)).click(); await dorme(2000);
          const tb = await espera(() => { const t = [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Situa/.test(x.tHead.innerText)); const proc = [...document.querySelectorAll('.dataTables_processing')].some(vis); return t && !proc && t.tBodies[0] && t.tBodies[0].rows.length ? t : null; }, 20000);
          let rows = [];
          if (tb) { try { const n = jQuery(tb).DataTable().rows({ page: 'all' }).nodes(); for (let i = 0; i < n.length; i++) if (n[i] && n[i].cells) rows.push(n[i]); } catch (e) {} if (!rows.length) rows = [...tb.tBodies[0].rows]; }
          const ano = String(hoje.getFullYear());
          const vigentes = rows.filter(r => r.cells.length > 3).map(r => {
            const per = limpa(r.cells[2].innerText), m = /\[(\d{2}\/\d{2}) a (\d{2}\/\d{2})(?: de (\d{4}))?/.exec(per);
            return { r, tb, componente: limpa(r.cells[1].innerText), periodo: per, ini: m ? dataBR(m[1], m[3] || ano) : null, fim: m ? dataBR(m[2], m[3] || ano) : null };
          }).filter(q => q.ini && q.fim && q.fim >= iso(hoje) && q.ini <= iso(limite));
          for (const q of vigentes) {
            try {
              try { jQuery(q.tb).DataTable().row(q.r).show().draw(false); await dorme(800); } catch (e) {}
              const ed = [...q.r.querySelectorAll('a,button')].find(a => /editar/i.test(a.title || a.getAttribute('data-original-title') || ''));
              ed.click();
              await espera(() => [...document.querySelectorAll('form textarea')].some(el => el.value && el.value.trim().length > 20), 20000);
              await dorme(800);
              const outros = [...document.querySelectorAll('form textarea')].filter(el => /^Outros/i.test(rotuloDe(el)) && el.value.trim());
              const texto = (outros[1] || outros[0] || { value: '' }).value;
              let topicos = texto.split('\n').map(l => limpa(l).replace(/^[•\-–*]\s*/, '')).filter(l => l.length > 3);
              if (topicos.length === 1) topicos = topicos[0].split(/;\s+/).filter(l => l.length > 3);
              T.quinzenas.push({ componente: q.componente, periodo: q.periodo.replace(/\s+-\s+\d+ dias letivos/, ''), ini: q.ini, fim: q.fim, topicos: topicos.slice(0, 12) });
              await clica('Planejamento'); await dorme(1500);
              jQuery('select[name=TipoDeRegistroPedagogicoId]').val(o.value).trigger('change'); await dorme(2000);
              (await espera(() => btn('Pesquisar'), 10000)).click(); await dorme(4000);
              // a tabela foi redesenhada: as linhas antigas não valem mais
              const tb2 = [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Situa/.test(x.tHead.innerText));
              if (tb2) { let rs = []; try { const n = jQuery(tb2).DataTable().rows({ page: 'all' }).nodes(); for (let i = 0; i < n.length; i++) if (n[i] && n[i].cells) rs.push(n[i]); } catch (e) {} for (const v of vigentes) { const nova = rs.find(x => x.cells.length > 3 && limpa(x.cells[1].innerText) === v.componente && limpa(x.cells[2].innerText) === v.periodo); if (nova) { v.r = nova; v.tb = tb2; } } }
            } catch (e) { T.erros.push('plano ' + q.componente + ': ' + String(e.message).slice(0, 80)); }
          }
        }
      }
    } catch (e) { T.erros.push(String(e.message).slice(0, 100)); }
  }
  // quem é o professor logado: o nome escolhido (NOME_NO_HORARIO) ou o nome que aparece no horário de mais turmas
  let eu = String(window.__PROF || '').toUpperCase().trim();
  if (!eu) {
    const conta = {};
    for (const t of out) for (const n of new Set(t.horario.flatMap(h => h.prof.split(/\s*[,;\/]\s*|\n/)).map(x => x.trim()).filter(x => x.length > 5))) conta[n] = (conta[n] || 0) + 1;
    eu = Object.entries(conta).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  }
  for (const t of out) t.horario = t.horario.filter(h => eu && h.prof.includes(eu)).map(({ prof, ...h }) => h);
  window.__HOJE_PROF = eu;
  try { await clica('Planejamento'); } catch (e) {}
  window.__HOJE = out;
})().catch(e => (window.__HOJE = { __erro: e.message }));
'iniciado';
