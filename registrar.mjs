// Registro de aula (conteúdo aplicado) a partir do plano quinzenal vigente.
// SALVAR=sim grava; qualquer outra coisa só preenche, lê de volta o que ficou e fecha sem salvar.
export async function registrarAula(page, opc) {
  const r = { turma: opc.turma, data: opc.data, salvar: opc.salvar, passos: [] };
  try { return await fluxo(page, opc, r); } catch (e) { r.erro = String(e.message).split('\n')[0].slice(0, 300); return r; }
}
async function fluxo(page, { turma, data, salvar, conteudo, atividades, componente, habilidades, horario, prof }, r) {
  const passo = t => r.passos.push(t);
  const ev = (f, a) => page.evaluate(f, a);
  const dorme = ms => page.waitForTimeout(ms);
  // clica num link da barra da turma pelo texto (espera ele aparecer)
  const clicaLink = async txt => {
    for (let i = 0; i < 40; i++) { const ok = await ev(t => { const a = [...document.querySelectorAll('a')].find(x => x.offsetParent && x.innerText.replace(/\s+/g, ' ').trim() === t); if (a) { a.click(); return true; } return false; }, txt); if (ok) { await dorme(800); return; } await dorme(500); }
    throw new Error('não achei o link "' + txt + '"');
  };
  const clicaBotao = async txt => {
    for (let i = 0; i < 40; i++) { const ok = await ev(t => { const b = [...document.querySelectorAll('button,a.btn')].find(x => x.offsetParent && x.innerText.replace(/\s+/g, ' ').trim() === t); if (b) { b.click(); return true; } return false; }, txt); if (ok) { await dorme(800); return; } await dorme(500); }
    throw new Error('não achei o botão "' + txt + '"');
  };
  // 1) turma
  const valor = await ev(t => { const o = [...document.getElementById('TurmaContextoId').options].find(x => x.text.includes(t)); return o ? o.value : null; }, turma);
  if (!valor) throw new Error('turma não encontrada');
  for (let i = 0; i < 3; i++) { await page.selectOption('#TurmaContextoId', valor, { force: true }); await dorme(6000); if (await ev(t => document.getElementById('TurmaContextoId').selectedOptions[0].text.includes(t), turma)) break; }
  passo('turma ' + await ev(() => document.getElementById('TurmaContextoId').selectedOptions[0].text.trim()));
  const [d, m, a] = data.split('/'); const iso = a + '-' + m + '-' + d;
  let alvo, plano = { habilidades: [] }, topico;
  if (conteudo) {   // aula sem plano quinzenal (ex.: Estudo Orientado): conteúdo e atividades vêm de fora
    alvo = { comp: componente || '' };
    plano = { habilidades: habilidades || [] };
    topico = conteudo;
    r.conteudo = conteudo; r.atividades = atividades || 'Aula expositiva e dialogada.';
    passo('sem plano: conteúdo informado');
  } else {
  // 2) plano quinzenal que cobre a data: lê habilidades, conteúdos e metodologia pela tela de edição (sem salvar)
  await clicaLink('Planejamento'); await dorme(3500);
  await ev(() => { const s = document.querySelector('select[name=TipoDeRegistroPedagogicoId]'); const o = [...s.options].find(x => /^PLANO DE AULA$/i.test(x.text.trim())); jQuery(s).val(o.value).trigger('change'); });
  await dorme(2500);
  await clicaBotao('Pesquisar'); await dorme(6000);
  alvo = await ev(iso0 => {
    const tb = [...document.querySelectorAll('table')].find(x => x.offsetParent && x.tHead && /Situa/.test(x.tHead.innerText));
    let rows = []; try { const n = jQuery(tb).DataTable().rows({ page: 'all' }).nodes(); for (let i = 0; i < n.length; i++) if (n[i] && n[i].cells) rows.push(n[i]); } catch (e) {}
    if (!rows.length) rows = [...tb.tBodies[0].rows];
    const ano = iso0.slice(0, 4), br = s => { const m = /(\d{2})\/(\d{2})/.exec(s); return m ? ano + '-' + m[2] + '-' + m[1] : ''; };
    const cand = rows.filter(r => r.cells.length > 3).map(r => { const p = r.cells[2].innerText.replace(/\s+/g, ' '); const m = /\[(\d{2}\/\d{2}) a (\d{2}\/\d{2})/.exec(p); return { r, comp: r.cells[1].innerText.trim(), periodo: p, ini: m ? br(m[1]) : '', fim: m ? br(m[2]) : '' }; }).filter(c => c.ini && c.ini <= iso0 && iso0 <= c.fim);
    if (!cand.length) return null;
    const c = cand[0];
    try { jQuery(tb).DataTable().row(c.r).show().draw(false); } catch (e) {}
    window.__LINHA = c.r;
    return { comp: c.comp, periodo: c.periodo.trim(), ini: c.ini, fim: c.fim };
  }, iso);
  if (!alvo) throw new Error('nenhum plano quinzenal cobre ' + data);
  passo('plano: ' + alvo.comp + ' · ' + alvo.periodo);
  await dorme(1000);
  await ev(() => [...window.__LINHA.querySelectorAll('a,button')].find(x => /editar/i.test(x.title || x.getAttribute('data-original-title') || '')).click());
  await page.waitForFunction(() => [...document.querySelectorAll('form textarea')].some(el => el.value && el.value.trim().length > 20), null, { timeout: 25000 });
  await dorme(1000);
  plano = await ev(() => {
    const rot = el => { const g = el.closest('.form-group,[class*=col-]'); const l = (el.id && document.querySelector('label[for="' + el.id + '"]')) || (g && g.querySelector('label')); return (l ? l.innerText : '').replace(/\s+/g, ' ').trim(); };
    const hab = [...document.querySelectorAll('form select[multiple]')].find(s => /HABILIDADES/i.test(rot(s)));
    const outros = [...document.querySelectorAll('form textarea')].filter(t => /^Outros/i.test(rot(t)));
    const met = [...document.querySelectorAll('form textarea')].find(t => /Metodolog/i.test(rot(t)));
    return {
      habilidades: hab ? [...hab.selectedOptions].map(o => (/(EM\d{2}[A-Z]{2,4}\d{3}|EF\d{2}[A-Z]{2}\d{2})/.exec(o.text) || [])[1]).filter(Boolean) : [],
      conteudo: (outros[1] || outros[0] || { value: '' }).value,
      metodologia: met ? met.value : '',
    };
  });
  const topicos = plano.conteudo.split('\n').map(l => l.replace(/^[\s•\-–*]+/, '').trim()).filter(l => l.length > 3);
  r.plano = { habilidades: plano.habilidades, topicos };
  // 3) qual tópico cabe a esta aula: as aulas do componente na quinzena, em ordem (pelo horário da turma)
  await clicaLink('Horário de Aula'); await dorme(4000);
  const grade = await page.evaluate(([comp, prof]) => {
    const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']; let dia = -1; const out = [];
    for (const r of document.querySelectorAll('table tr')) { if (!r.offsetParent) continue; const c = [...r.cells].map(x => x.innerText.replace(/\s+/g, ' ').trim()); const dd = DIAS.findIndex(n => c.length && c.join(' ').toLowerCase().startsWith(n)); if (dd >= 0 && !c.some(x => /\d{2}:\d{2}/.test(x))) { dia = dd; continue; } const i = c.findIndex(x => /^\d{2}:\d{2}\s*às\s*\d{2}:\d{2}$/.test(x)); if (i >= 0 && dia >= 0 && c[i + 1] === comp && (!prof || c.slice(i + 1).join(' ').toUpperCase().includes(prof))) out.push({ dia, ini: c[i].slice(0, 5) }); }
    return out;
  }, [alvo.comp, String(prof || '').toUpperCase()]);
  const seq = [];
  for (let t = new Date(alvo.ini + 'T12:00:00Z'); t.toISOString().slice(0, 10) <= alvo.fim; t = new Date(t.getTime() + 864e5)) for (const g of grade.filter(g => g.dia === t.getUTCDay()).sort((x, y) => x.ini.localeCompare(y.ini))) seq.push(t.toISOString().slice(0, 10) + ' ' + g.ini);
  const idx = Math.max(0, seq.findIndex(s => s.startsWith(iso)));
  topico = topicos.length ? topicos[Math.min(topicos.length - 1, Math.floor(idx * topicos.length / Math.max(1, seq.length)))] : '';
  r.aula = (idx + 1) + ' de ' + seq.length;
  r.conteudo = topico;
  r.atividades = 'Aula expositiva e dialogada.';
  }
  // 4) abre o "Adicionar" do conteúdo aplicado e preenche
  await clicaLink('Conteúdo Aplicado'); await dorme(5000);
  await clicaBotao('Adicionar');
  const campo = page.locator('input[name=DataAula]');
  await campo.waitFor({ state: 'visible', timeout: 15000 });
  await campo.click(); await dorme(500);
  await page.keyboard.type(data, { delay: 90 }); await dorme(500);
  await ev(d0 => { const el = document.querySelector('input[name=DataAula]'); try { jQuery(el).datepicker('setDate', d0); jQuery(el).datepicker('hide'); } catch (e) {} jQuery(el).trigger('change'); }, data);
  await dorme(7000);
  const aviso = (await page.locator('.swal2-popup:visible, .bootbox:visible').allInnerTexts().catch(() => [])).join(' ').replace(/\s+/g, ' ').trim();
  if (aviso) { r.aviso = aviso; await page.locator('button:visible', { hasText: /^\s*Ok\s*$/ }).first().click().catch(() => {}); throw new Error('o SGE recusou a data: ' + aviso.slice(0, 150)); }
  passo('data aceita');
  // componente
  const compOk = await ev(comp => { const s = document.querySelector('.modal select[name=GradeEscolarId]'); const vals = s ? [...s.options].filter(x => x.value) : []; const o = comp ? vals.find(x => x.text.trim() === comp) : (vals.length === 1 ? vals[0] : null); if (!o) return [...(s ? s.options : [])].map(x => x.text.trim()).join(' | ') || 'sem lista'; jQuery(s).val(o.value).trigger('change'); return true; }, alvo.comp);
  if (compOk !== true) throw new Error('componente ' + alvo.comp + ' não está na lista: ' + compOk);
  await dorme(4000);
  // horário: marca os horários livres que aparecerem para o dia
  r.horarios = await ev(h => { const s = document.querySelector('.modal select[name=HorariosIds]'); let ops = [...s.options].filter(o => o.value); if (h) ops = ops.filter(o => o.text.trim().startsWith(h)); jQuery(s).val(ops.map(o => o.value)).trigger('change'); return ops.map(o => o.text.trim()); }, horario || '');
  if (!r.horarios.length) throw new Error('nenhum horário livre para esse componente nessa data');
  await dorme(2500);
  // não é interdisciplinar
  await ev(() => { const n = [...document.querySelectorAll('.modal input[type=radio]')].find(x => /n[ãa]o/i.test((x.closest('label') || x.parentElement || {}).innerText || x.value)); if (n) n.click(); });
  // habilidades do plano (pelo código)
  r.habilidadesMarcadas = await ev(cods => {
    const rot = el => { const g = el.closest('.form-group,[class*=col-]'); const l = g && g.querySelector('label'); return (l ? l.innerText : '').replace(/\s+/g, ' ').trim(); };
    const s = [...document.querySelectorAll('.modal select[multiple]')].find(x => /HABILIDADES/i.test(rot(x)));
    if (!s) return ['(sem lista de habilidades)'];
    const vals = [...s.options].filter(o => cods.some(c => o.text.includes(c))).map(o => o.value);
    jQuery(s).val(vals).trigger('change');
    return [...s.selectedOptions].map(o => o.text.trim().slice(0, 90));
  }, plano.habilidades);
  // textos: conteúdo no "Outros" do objeto de conhecimento e as atividades
  await ev(([cont, atv]) => {
    const rot = el => { const g = el.closest('.form-group,[class*=col-]'); const l = g && g.querySelector('label'); return (l ? l.innerText : '').replace(/\s+/g, ' ').trim(); };
    const ts = [...document.querySelectorAll('.modal textarea')];
    const outros = ts.filter(t => /^OUTROS/i.test(rot(t)));
    const alvoTxt = outros[1] || outros[0];
    const atvTxt = ts.find(t => /ATIVIDADES/i.test(rot(t)));
    for (const [el, v] of [[alvoTxt, cont], [atvTxt, atv]]) if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  }, [topico, r.atividades]);
  r.componente = await ev(() => { const s = document.querySelector('.modal select[name=GradeEscolarId]'); return s && s.selectedOptions[0] ? s.selectedOptions[0].text.trim() : ''; });
  // 5) lê de volta exatamente o que ficou no formulário
  r.formulario = await ev(() => {
    const rot = el => { const g = el.closest('.form-group,[class*=col-]'); const l = g && g.querySelector('label'); return (l ? l.innerText : '').replace(/\s+/g, ' ').trim().slice(0, 60); };
    const out = {};
    for (const el of document.querySelectorAll('.modal input[name=DataAula], .modal select, .modal textarea, .modal input[type=radio]:checked')) {
      const k = rot(el) || el.name;
      if (el.tagName === 'SELECT') { const v = [...el.selectedOptions].map(o => o.text.trim().slice(0, 90)).filter(Boolean); if (v.length) out[k] = v; }
      else if (el.type === 'radio') out[k + ' (opção)'] = (el.closest('label') || el.parentElement).innerText.trim();
      else if (el.value) out[k] = el.value;
    }
    return out;
  });
  if (salvar) {
    await page.locator('.modal:visible button:visible', { hasText: /^\s*Salvar\s*$/ }).first().click();
    await dorme(6000);
    r.depoisDeSalvar = (await page.locator('.swal2-popup:visible, .bootbox:visible, .toast:visible, .alert:visible').allInnerTexts().catch(() => [])).join(' ').replace(/\s+/g, ' ').trim().slice(0, 300);
    await page.locator('button:visible', { hasText: /^\s*Ok\s*$/ }).first().click().catch(() => {});
    passo('salvo');
  } else {
    await page.locator('.modal:visible button:visible', { hasText: /^\s*Fechar\s*$/ }).first().click().catch(() => {});
    passo('fechado sem salvar');
  }
  return r;
}
