// CADASTRAR PLANO DE AULA (grava no SGE só quando __CAD.salvar = true): abre "Adicionar" no Planejamento, escolhe
// componente, periodicidade e período, preenche os campos com o plano da IA, confere e salva.
window.__CAD_R = null;
window.__CAD_P = (async () => {
  const A = window.__CAD;
  const r = { turma: A.turma, componente: A.componente, periodo: A.periodo, passos: [] };
  const dorme = ms => new Promise(res => setTimeout(res, ms));
  const espera = async (f, max = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < max) { const v = f(); if (v) return v; await dorme(300); } return null; };
  const vis = e => e && e.offsetParent;
  const limpa = t => String(t || '').replace(/[ \t]+/g, ' ').trim();
  const link = txt => [...document.querySelectorAll('a')].find(a => vis(a) && a.innerText.replace(/\s+/g, ' ').trim() === txt);
  const clica = async txt => { const a = await espera(() => link(txt), 15000); if (!a) throw new Error('não achei "' + txt + '"'); a.click(); await dorme(800); };
  const btn = (re, raiz = document) => [...raiz.querySelectorAll('button,a.btn,a')].find(b => vis(b) && re.test(b.innerText.replace(/\s+/g, ' ').trim()));
  const rot = el => { const g = el.closest('.form-group,[class*=col-]'); const l = (el.id && document.querySelector('label[for="' + el.id + '"]')) || (g && g.querySelector('label')); return limpa(l ? l.innerText : ''); };
  try {
    const sel = document.getElementById('TurmaContextoId');
    if (sel.value !== A.turmaV) { jQuery(sel).val(A.turmaV).trigger('change'); await dorme(4000); }
    // abre o "Adicionar" (tenta de novo se a tela demorar)
    let modal = null;
    for (let k = 0; k < 3 && !modal; k++) {
      await clica('Planejamento'); await dorme(3000 + k * 2000);
      const tipo = await espera(() => document.querySelector('select[name=TipoDeRegistroPedagogicoId]'), 15000);
      if (!tipo) continue;
      jQuery(tipo).val([...tipo.options].find(o => /^PLANO DE AULA$/i.test(o.text.trim())).value).trigger('change'); try { jQuery(tipo).selectpicker('refresh'); } catch (e) {} await dorme(2500);
      const pq = await espera(() => btn(/^Pesquisar$/), 10000); if (pq) { pq.click(); await dorme(3000); }
      // o SGE só monta as listas de competências e habilidades do formulário depois de abrir um plano uma vez:
      // abre o primeiro plano da lista (só para ler) e volta
      if (k === 0) {
        const tb = await espera(() => { const t = [...document.querySelectorAll('table')].find(x => vis(x) && x.tHead && /Situa/.test(x.tHead.innerText)); return t && t.tBodies[0] && t.tBodies[0].rows.length ? t : null; }, 20000);
        const ed = tb && [...tb.tBodies[0].querySelectorAll('a,button')].find(x => /editar|visualizar/i.test(x.title || x.getAttribute('data-original-title') || ''));
        if (ed) { ed.click(); await espera(() => [...document.querySelectorAll('form textarea')].some(el => el.value && el.value.trim().length > 5), 20000); await dorme(1500); const v = btn(/^Voltar$/); if (v) { v.click(); await dorme(2500); } }
        const pq2 = await espera(() => btn(/^Pesquisar$/), 10000); if (pq2) { pq2.click(); await dorme(3000); }
      }
      const ad = await espera(() => btn(/^Adicionar$/), 15000);
      if (!ad) continue;
      ad.click();
      modal = await espera(() => [...document.querySelectorAll('.modal')].find(m => m.getBoundingClientRect().height > 0 && m.querySelector('select[name=GradeEscolarId]')), 20000);
    }
    if (!modal) throw new Error('o formulário de adicionar não abriu');
    await dorme(4000);   // deixa o formulário terminar de montar (senão as listas somem ao escolher o componente)
    const q = n => modal.querySelector(`select[name=${n}]`);
    // só atualiza o enfeite visual que a lista já usa (chamar o plugin errado transforma a lista e quebra o SGE)
    const atualiza = s => { const j = jQuery(s); try { if (j.data('multiselect')) j.multiselect('refresh'); } catch (e) {} try { if (j.data('selectpicker')) j.selectpicker('refresh'); } catch (e) {} try { if (j.data('select2')) j.trigger('change.select2'); } catch (e) {} };
    const escolhe = async (s, re, ms = 2500) => { const o = [...s.options].find(x => re.test(limpa(x.text))); if (!o) return false; jQuery(s).val(o.value).trigger('change'); atualiza(s); await dorme(ms); return true; };
    // o SGE recarrega as listas (competências, habilidades, objetos) a cada escolha: espera voltarem antes do próximo passo
    const listasProntas = () => espera(() => [...document.querySelectorAll('select[multiple]')].filter(x => /ItemDoAgrupador/.test((x.name || '') + ' ' + (x.id || '')) && x.options.length).length >= 3, 20000);
    await listasProntas();
    if (!(await escolhe(q('GradeEscolarId'), new RegExp('^' + A.componente + '$', 'i'), 1500))) throw new Error('componente não aparece: ' + A.componente);
    await dorme(3000);
    await listasProntas();
    if (!(await escolhe(q('Periodicidade'), /^Quinzenal$/i, 3500))) throw new Error('sem periodicidade quinzenal');
    await listasProntas();
    const per = await espera(() => [...q('Periodo').options].find(o => limpa(o.text) === A.periodo), 10000);
    if (!per) throw new Error('o período já tem plano ou não está aberto: ' + A.periodo);
    jQuery(q('Periodo')).val(per.value).trigger('change'); await dorme(2500);
    await listasProntas(); await dorme(1500);
    await dorme(6000);
    r.passos.push('componente, quinzenal e período escolhidos');
    const P = A.plano;
    // listas: marca pelos números/códigos
    const marca = (s, testa) => { if (!s) return 0; let n = 0; for (const o of s.options) { const ok = testa(limpa(o.text)); if (ok) { o.selected = true; n++; } } jQuery(s).trigger('change'); atualiza(s); return n; };
    // listas do formulário: reconhece pelo conteúdo (o SGE recria as listas depois do período)
    const listas = () => [...document.querySelectorAll('select[multiple]')].filter(x => /ItemDoAgrupador/.test((x.name || '') + ' ' + (x.id || '')));
    const multi = re => {
      const L = listas();
      if (re.source.includes('HABILIDADES')) return L.find(x => [...x.options].some(o => /^\(?EM13[A-Z]{3}\d/.test(limpa(o.text))));
      if (re.source.includes('Específicas')) return L.find(x => [...x.options].some(o => /Competência \d/.test(o.text)));
      if (re.source.includes('Gerais')) return L.find(x => [...x.options].some(o => /^\d+\.\s?Conhecimento/.test(limpa(o.text))));
      return L.find(x => re.test(rot(x)));
    };
    // as listas carregam depois do período: espera aparecer alguma habilidade do componente
    await espera(() => { const h = multi(/HABILIDADES/i); return h && [...h.options].some(o => (P.habilidades || []).some(c => o.text.includes(c))); }, 25000);
    const hs = multi(/HABILIDADES/i);
    r.diag = { habilidadesOpcoes: hs ? hs.options.length : -1, exemplo: hs ? [...hs.options].filter(o => /MAT/.test(o.text)).slice(0, 2).map(o => limpa(o.text).slice(0, 40)) : [], selects: listas().map(s => (s.name || '').slice(-4) + ':' + s.options.length) };
    r.marcadas = {
      gerais: marca(multi(/Competências Gerais/i), t => (P.competenciasGerais || []).some(n => t.startsWith(n + '.'))),
      especificas: marca(multi(/Competências Específicas/i), t => /matem/i.test(t) && (P.competenciasEspecificas || []).some(n => new RegExp('Competência ' + n + '[.:]').test(t))),
      habilidades: marca(multi(/HABILIDADES/i), t => (P.habilidades || []).some(c => t.includes(c))),
    };
    // textos: pelo rótulo; os dois "Outros" são objetivos (depois das habilidades) e conteúdos (depois dos objetos)
    let outros = 0;
    const preencher = (el, v) => { el.value = v || ''; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    for (const el of modal.querySelectorAll('textarea')) {
      const rr = rot(el);
      if (/^Outros$/i.test(rr)) preencher(el, outros++ === 0 ? P.objetivos : P.conteudos);
      else if (/Unidade Temática/i.test(rr)) preencher(el, P.unidadeTematica);
      else if (/^Metodologias?$/i.test(rr)) preencher(el, P.metodologias);
      else if (/Recursos/i.test(rr)) preencher(el, P.recursos);
      else if (/^Avaliação$/i.test(rr)) preencher(el, P.avaliacao);
      else if (/^Refer/i.test(rr)) preencher(el, P.referencias);
      else if (/^Observa/i.test(rr)) preencher(el, P.observacoes);
    }
    r.passos.push('campos preenchidos');
    r.conferido = { outros, habilidades: r.marcadas.habilidades, conteudo: (P.conteudos || '').split('\n').length + ' linha(s)' };
    if (!A.salvar) { const f = btn(/^Voltar$/, modal) || btn(/^×$/, modal); if (f) f.click(); r.passos.push('não salvei (prévia)'); window.__CAD_R = r; return; }
    btn(/^Salvar$/, modal).click();
    const ok = await espera(() => { const t = document.body.innerText; if (/Sucesso|salvo com sucesso/i.test(t)) return 'ok'; const e = [...document.querySelectorAll('.field-validation-error,.validation-summary-errors,.toast-error,.alert-danger')].find(vis); return e ? 'erro: ' + limpa(e.innerText).slice(0, 160) : null; }, 20000);
    r.salvo = ok === 'ok';
    if (!r.salvo) r.erro = ok || 'o SGE não confirmou';
    r.passos.push(r.salvo ? 'salvo' : 'não salvou');
  } catch (e) { r.erro = String(e.message).slice(0, 200); }
  window.__CAD_R = r;
})();
'iniciado';
