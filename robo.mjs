// Robô do Painel do SGE — só leitura, a não ser que você ligue a gravação (variável AUTOMACAO) e, se quiser, a IA.
// Entra no SGE com o seu usuário (segredos do GitHub), percorre as suas turmas e escreve o resumo numa issue deste
// repositório: pendências por escola e turma (aulas sem registro, frequência, planos, notas e avaliações) e as aulas
// do dia. Nada de dados de alunos: só contagens, datas e nomes de turma/componente.
// Regras: uma tentativa de login por execução; o navegador só acessa o SGE; nada é salvo em disco; o log só mostra números.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { pendenciasTurma, agendaDoDia, curto } from './regras.mjs';
import { registrarAula } from './registrar.mjs';
import { createHash } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { temIA, perguntar, pedidoPlano } from './ia.mjs';

const SGE = 'https://sge.seduc.to.pontoid.com.br/';
// o SGE e a biblioteca jQuery que a própria tela de login do SGE carrega do CDN do Google
const PERMITIDOS = ['sge.seduc.to.pontoid.com.br', 'ajax.googleapis.com'];
const { SGE_USUARIO, SGE_SENHA, GITHUB_TOKEN, GITHUB_REPOSITORY, NOME_NO_HORARIO } = process.env;
// gravação no SGE: desligada (padrão), "aprovar" (o professor marca as aulas na issue) ou "automatico"
const AUTOMACAO = ['aprovar', 'automatico'].includes(process.env.AUTOMACAO) ? process.env.AUTOMACAO : 'desligada';
const ATIVIDADES = process.env.ATIVIDADES_PADRAO || 'Aula expositiva e dialogada.';
const MODO = process.env.MODO === 'registrar' ? 'registrar' : 'painel';
// planos quinzenais escritos pela IA (só com o segredo CLAUDE_CODE_OAUTH_TOKEN e a gravação ligada)
const idPlano = p => createHash('sha256').update(['plano', p.turma, p.componente, p.periodo].join('|')).digest('hex').slice(0, 10);
const idDe = a => createHash('sha256').update([a.turma, a.data, a.horario, a.componente].join('|')).digest('hex').slice(0, 10);
const TITULO = 'Painel do SGE';
const ler = f => readFileSync(new URL('./' + f, import.meta.url), 'utf8');

async function gh(caminho, opcoes = {}) {
  const r = await fetch('https://api.github.com/repos/' + GITHUB_REPOSITORY + caminho, {
    ...opcoes, headers: { Authorization: 'Bearer ' + GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
  });
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return r.json();
}
// uma issue só ("Painel do SGE"), atualizada todo dia + um comentário curto (é ele que avisa no celular)
async function issueDoPainel() {
  const lista = await gh('/issues?state=all&per_page=50&creator=github-actions%5Bbot%5D');
  return lista.find(i => i.title === TITULO && !i.pull_request) || null;
}
async function publicar(corpo, aviso) {
  let it = await issueDoPainel();
  if (!it) it = await gh('/issues', { method: 'POST', body: JSON.stringify({ title: TITULO, body: corpo }) });
  else await gh('/issues/' + it.number, { method: 'PATCH', body: JSON.stringify({ body: corpo, state: 'open' }) });
  await gh('/issues/' + it.number + '/comments', { method: 'POST', body: JSON.stringify({ body: aviso }) });
  console.log('issue atualizada: #' + it.number);
}

function secaoAulas(prep, feitas) {
  if (!prep) return [];
  const l = ['## ✍️ Aulas prontas para registrar', ''];
  if (feitas && feitas.length) { l.push('_Registradas agora pelo robô:_', ...feitas.map(f => '- ' + f), ''); }
  if (!prep.itens.length) l.push('Nenhuma aula com plano quinzenal ficou sem registro. 👏', '');
  else {
    if (AUTOMACAO === 'aprovar') l.push('_Marque as aulas que o robô deve registrar no SGE. Ele grava na hora e responde aqui._', '');
    for (const a of prep.itens) l.push((AUTOMACAO === 'aprovar' ? '- [ ] ' : '- ') + '**' + a.turma + '** · ' + a.data + ' · ' + a.horario + ' · ' + a.componente + ' — ' + a.conteudo + ' _(aula ' + a.aula + ' · ' + a.quinzena + (a.habilidades.length ? ' · hab. ' + a.habilidades.join(', ') : '') + ')_ <!-- aula:' + idDe(a) + ' -->');
    l.push('');
  }
  for (const v of prep.avisos || []) l.push('> ⚠️ ' + v);
  // dados das aulas (para o robô gravar exatamente o que foi mostrado)
  l.push('', '<!-- dados-aulas:' + Buffer.from(JSON.stringify(prep.itens)).toString('base64') + ' -->', '');
  return l;
}

function secaoPlanos(planos, feitos) {
  if (!planos) return [];
  const l = ['## 🗓️ Planos quinzenais escritos pela IA', ''];
  if (feitos && feitos.length) l.push('_Cadastrados agora pelo robô:_', ...feitos.map(f => '- ' + f), '');
  if (!planos.itens.length && !(feitos && feitos.length)) l.push('Nenhuma quinzena sem plano agora. 👏', '');
  if (planos.itens.length) {
    if (AUTOMACAO === 'aprovar') l.push('_Confira o plano (toque em "ver o plano") e marque os que o robô deve cadastrar no SGE._', '');
    for (const p of planos.itens) {
      l.push((AUTOMACAO === 'aprovar' ? '- [ ] ' : '- ') + rotuloPlano(p) + ' <!-- plano:' + idPlano(p) + ' -->');
      l.push('  <details><summary>ver o plano</summary>', '', ...textoPlano(p.plano).flatMap(x => ['  ' + x, '']), '  </details>');
    }
    l.push('');
  }
  for (const v of planos.avisos || []) l.push('> ⚠️ ' + v);
  l.push('', '<!-- dados-planos:' + deflateRawSync(Buffer.from(JSON.stringify(planos.itens))).toString('base64') + ' -->', '');   // compactado: a issue tem limite de tamanho
  return l;
}
const rotuloPlano = p => '**' + p.turma + '** · ' + p.componente + ' · ' + String(p.periodo).split('[')[0].trim() + ' ' + (/\[(.*?) de \d{4}/.exec(p.periodo) || ['', ''])[1];
function textoPlano(P) {
  const t = (rotulo, v) => (v ? ['**' + rotulo + ':** ' + String(Array.isArray(v) ? v.join(', ') : v).replace(/\n/g, '<br>')] : []);
  return [
    ...t('Unidade temática', P.unidadeTematica), ...t('Habilidades', P.habilidades), ...t('Objetivos', P.objetivos), ...t('Conteúdos (um por aula)', P.conteudos),
    ...t('Metodologias', P.metodologias), ...t('Recursos', P.recursos), ...t('Avaliação', P.avaliacao), ...t('Referências', P.referencias), ...t('Observações', P.observacoes),
  ];
}
async function escreverPlanos(page, prof) {
  await page.evaluate(n => { window.__PROF = n; }, prof);
  await page.evaluate(ler('planos-ia.js'));
  const lido = await page.waitForFunction(() => window.__PLANOS_IA, null, { timeout: 30 * 60 * 1000, polling: 5000 }).then(h => h.jsonValue()).catch(() => ({ itens: [], avisos: ['a leitura dos planos não terminou'] }));
  const out = { itens: [], avisos: [...(lido.avisos || [])] };
  const nome = prof ? prof.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()) : 'do professor';
  for (const item of lido.itens || []) for (const per of item.faltando) {
    try { out.itens.push({ turma: item.turma, turmaV: item.turmaV, componente: item.componente, periodo: per.texto, plano: perguntar(pedidoPlano(item, per, nome)) }); }
    catch (e) { out.avisos.push(item.turma + ' · ' + item.componente + ': a IA não escreveu o plano (' + String(e.message).slice(0, 100) + ')'); }
  }
  console.log('planos escritos pela IA:', out.itens.length);
  return out;
}
async function cadastrarPlanos(page, itens) {
  const out = [];
  for (const p of itens) {
    await page.evaluate(a => { window.__CAD = a; window.__CAD_R = null; }, { ...p, salvar: true });
    await page.evaluate(ler('cadastrar-plano.js'));
    const r = await page.waitForFunction(() => window.__CAD_R, null, { timeout: 4 * 60 * 1000, polling: 2000 }).then(h => h.jsonValue()).catch(() => ({ erro: 'demorou demais' }));
    out.push({ p, ok: !!r.salvo, msg: r.salvo ? 'cadastrado' : r.erro || 'sem confirmação do SGE' });
    console.log('plano', p.turma, p.componente, r.salvo ? 'cadastrado' : 'falhou');
  }
  return out;
}

function montar(res, agenda, agora, prep, feitas, planos, planosFeitos) {
  const quando = new Date(agora - 3 * 3600e3).toISOString().replace('T', ' ').slice(0, 16).split(' ');
  const data = quando[0].split('-').reverse().join('/') + ' às ' + quando[1];
  const linhas = ['# 📋 ' + TITULO, '', '_Atualizado em ' + data + ' (só leitura — nenhum dado de aluno)._', ''];
  let total = 0;
  const h = agendaDoDia(agenda, agora);
  linhas.push('## 📅 ' + (h ? h.rotulo : 'Aulas'), '');
  if (!h) linhas.push('Sem aulas planejadas nos próximos dias.', '');
  else {
    for (const a of h.aulas) linhas.push('- **' + a.hora + ' · ' + a.turma + ' · ' + a.componente + '** — ' + (a.conteudo || '_sem plano quinzenal para este dia_') + (a.aula ? ' _(aula ' + a.aula + ')_' : '') + ' · ' + a.escola);
    linhas.push('');
  }
  for (const e of res.escolas) {
    const blocos = [];
    for (const t of e.turmas) {
      const p = pendenciasTurma(t, agora);
      total += p.length;
      blocos.push('- **' + String(t.turma).split('/')[0] + '** (' + t.turno + '): ' + (p.length ? p.join(' · ') : '✅ tudo em dia'));
    }
    linhas.push('## 🏫 ' + curto(e.escola), '', ...blocos, '');
  }
  linhas.push(...secaoPlanos(planos, planosFeitos));
  linhas.push(...secaoAulas(prep, feitas));
  linhas.push('---', '_Robô do Painel do SGE · ' + (AUTOMACAO === 'desligada' ? 'só leitura' : AUTOMACAO === 'aprovar' ? 'grava no SGE só com a sua aprovação' : 'grava no SGE automaticamente') + (AUTOMACAO !== 'desligada' ? (temIA() ? ' · IA ligada (planos quinzenais)' : ' · IA desligada') : '') + ' · roda de segunda a sábado às 18h._');
  return { corpo: linhas.join('\n'), aviso: total ? '🔔 ' + data + ': **' + total + (total === 1 ? ' pendência' : ' pendências') + '** no SGE — veja o resumo acima.' : '✅ ' + data + ': tudo em dia no SGE.' };
}

async function gravar(page, itens, prof) {
  const out = [];
  for (const a of itens) {
    const r = await registrarAula(page, { turma: a.turma, data: a.data, salvar: true, conteudo: a.conteudo, atividades: ATIVIDADES, componente: a.componente, habilidades: a.habilidades, horario: a.horario, prof });
    const ok = !r.erro && /sucesso/i.test(r.depoisDeSalvar || '');
    out.push({ a, ok, msg: ok ? 'registrada' : (r.erro || r.depoisDeSalvar || 'sem confirmação do SGE') });
    console.log('registro', a.turma, a.data, a.horario, ok ? 'ok' : 'falhou');
  }
  return out;
}
const rotuloAula = a => '**' + a.turma + '** · ' + a.data + ' · ' + a.horario + ' · ' + a.componente;

if (!SGE_USUARIO || !SGE_SENHA) { console.log('Faltam os segredos SGE_USUARIO e SGE_SENHA no ambiente "sge" (veja o LEIAME).'); process.exit(1); }

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Araguaina', viewport: { width: 1366, height: 900 } });
  await ctx.route('**/*', rota => {
    const u = new URL(rota.request().url());
    return u.protocol === 'data:' || u.protocol === 'blob:' || PERMITIDOS.includes(u.hostname) ? rota.continue() : rota.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(SGE, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2000);
  if (!(await page.locator('#TurmaContextoId').count())) {
    const senha = page.locator('input[type=password]:visible').first();
    const form = page.locator('form', { has: senha }).first();
    await ((await form.count()) ? form : page).locator('input:visible:not([type=password]):not([type=hidden]):not([type=checkbox])').first().fill(SGE_USUARIO, { timeout: 20000 });
    await senha.fill(SGE_SENHA, { timeout: 20000 });
    const botao = page.getByRole('button', { name: /entrar/i }).first();
    if (await botao.count()) await botao.click(); else await senha.press('Enter');
  }
  const entrou = await page.waitForSelector('#TurmaContextoId', { state: 'attached', timeout: 45000 }).then(() => true).catch(() => false);
  if (!entrou) {
    console.log('não entrou no SGE');
    await publicar('# 📋 ' + TITULO + '\n\n🔌 **Não consegui entrar no SGE.** Confira o usuário e a senha nos segredos do ambiente `sge` (Settings → Environments → sge). O robô não tenta de novo hoje, para não bloquear a conta.', '🔌 Não consegui entrar no SGE hoje.');
  } else {
    console.log('login ok');
    if (MODO === 'registrar') {
      const it = await issueDoPainel();
      const corpo = it ? it.body || '' : '';
      const dados = /<!-- dados-aulas:([A-Za-z0-9+/=]+) -->/.exec(corpo);
      const todos = dados ? JSON.parse(Buffer.from(dados[1], 'base64').toString('utf8')) : [];
      const marcados = new Set([...corpo.matchAll(/^- \[[xX]\] .*<!-- aula:([0-9a-f]{10}) -->\s*$/gm)].map(m => m[1]));
      const fila = todos.filter(a => marcados.has(idDe(a)));
      const dp = /<!-- dados-planos:([A-Za-z0-9+/=]+) -->/.exec(corpo);
      const planosTodos = dp ? JSON.parse(inflateRawSync(Buffer.from(dp[1], 'base64')).toString('utf8')) : [];
      const planosMarcados = new Set([...corpo.matchAll(/^- \[[xX]\] .*<!-- plano:([0-9a-f]{10}) -->\s*$/gm)].map(m => m[1]));
      const filaPlanos = planosTodos.filter(p => planosMarcados.has(idPlano(p)));
      console.log('aulas marcadas:', fila.length, '| planos marcados:', filaPlanos.length);
      if (AUTOMACAO === 'desligada' || (!fila.length && !filaPlanos.length)) { await browser.close(); process.exit(0); }
      // primeiro os planos (as aulas dependem deles)
      const resP = await cadastrarPlanos(page, filaPlanos);
      const res = await gravar(page, fila, NOME_NO_HORARIO ? NOME_NO_HORARIO.toUpperCase() : '');
      let novo = corpo;
      for (const r of resP) novo = novo.replace(new RegExp('^- \\[[xX]\\] .*<!-- plano:' + idPlano(r.p) + ' -->\\s*$', 'm'), () => (r.ok ? '- ✅ ' : '- ⚠️ ') + rotuloPlano(r.p) + ' — ' + (r.ok ? 'cadastrado no SGE' : 'não cadastrei: ' + String(r.msg).slice(0, 140)));
      for (const r of res) novo = novo.replace(new RegExp('^- \\[[xX]\\] .*<!-- aula:' + idDe(r.a) + ' -->\\s*$', 'm'), () => (r.ok ? '- ✅ ' : '- ⚠️ ') + rotuloAula(r.a) + ' — ' + (r.ok ? 'registrada no SGE' : 'não registrei: ' + String(r.msg).slice(0, 140)));
      await gh('/issues/' + it.number, { method: 'PATCH', body: JSON.stringify({ body: novo }) });
      const okN = res.filter(r => r.ok).length, okP = resP.filter(r => r.ok).length;
      const partes = [];
      if (okP) partes.push('✅ ' + okP + (okP === 1 ? ' plano cadastrado' : ' planos cadastrados') + ' no SGE.');
      if (okN) partes.push('✅ ' + okN + (okN === 1 ? ' aula registrada' : ' aulas registradas') + ' no SGE.');
      if (res.length - okN + resP.length - okP) partes.push('⚠️ ' + (res.length - okN + resP.length - okP) + ' não deu certo — veja o motivo na lista.');
      await gh('/issues/' + it.number + '/comments', { method: 'POST', body: JSON.stringify({ body: partes.join(' ') }) });
      await page.locator('a', { hasText: /^\s*Sair\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
      await browser.close();
      process.exit(0);
    }
    await page.evaluate(ler('coletor.js'));
    const res = await page.waitForFunction(() => window.__SGE_RESULTADO || (window.__SGE_ERRO && { erro: window.__SGE_ERRO }), null, { timeout: 40 * 60 * 1000, polling: 5000 }).then(h => h.jsonValue());
    if (res.erro) throw new Error('coletor: ' + res.erro);
    await page.evaluate('window.__PROF = ' + JSON.stringify(NOME_NO_HORARIO || '') + ';\n' + ler('hoje.js'));
    const agenda = await page.waitForFunction(() => window.__HOJE, null, { timeout: 15 * 60 * 1000, polling: 5000 }).then(h => h.jsonValue()).catch(() => null);
    console.log('turmas:', res.escolas.reduce((n, e) => n + e.turmas.length, 0), '| aulas por semana:', Array.isArray(agenda) ? agenda.reduce((n, t) => n + t.horario.length, 0) : '?');
    // aulas sem registro que dá para montar pelo plano quinzenal (só se a gravação estiver ligada)
    let prep = null, feitas = null, planos = null, planosFeitos = null;
    if (AUTOMACAO !== 'desligada') {
      const prof = await page.evaluate(() => window.__HOJE_PROF || '');
      // IA: escreve os planos quinzenais que faltam (a partir do plano de curso do semestre)
      if (temIA()) {
        planos = await escreverPlanos(page, prof);
        if (AUTOMACAO === 'automatico' && planos.itens.length) {
          const r = await cadastrarPlanos(page, planos.itens);
          planosFeitos = r.map(x => (x.ok ? '✅ ' : '⚠️ ') + rotuloPlano(x.p) + (x.ok ? '' : ' — não cadastrei: ' + String(x.msg).slice(0, 140)));
          planos = { itens: [], avisos: planos.avisos };
        }
      }
      await page.evaluate('window.__PROF = ' + JSON.stringify(prof) + ';\n' + ler('preparar.js'));
      prep = await page.waitForFunction(() => window.__PREP, null, { timeout: 25 * 60 * 1000, polling: 5000 }).then(h => h.jsonValue()).catch(() => ({ itens: [], avisos: ['a preparação das aulas não terminou'] }));
      console.log('aulas para registrar:', prep.itens.length);
      for (const l of prep.diag || []) console.log('diag:', l);
      if (AUTOMACAO === 'automatico' && prep.itens.length) {
        const res2 = await gravar(page, prep.itens, prof);
        feitas = res2.map(r => (r.ok ? '✅ ' : '⚠️ ') + rotuloAula(r.a) + (r.ok ? '' : ' — não registrei: ' + String(r.msg).slice(0, 140)));
        prep = { itens: [], avisos: prep.avisos };
      }
    }
    const { corpo, aviso } = montar(res, Array.isArray(agenda) ? agenda : null, Date.now(), prep, feitas, planos, planosFeitos);
    await publicar(corpo, aviso);
    await page.locator('a', { hasText: /^\s*Sair\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
  }
} catch (e) {
  console.log('erro:', String(e && e.message || e).split('\n')[0].slice(0, 160));
  process.exitCode = 1;
} finally {
  await browser.close();
}
