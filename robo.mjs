// Robô do Painel do SGE — SÓ LEITURA.
// Entra no SGE com o seu usuário (segredos do GitHub), percorre as suas turmas e escreve o resumo numa issue deste
// repositório: pendências por escola e turma (aulas sem registro, frequência, planos, notas e avaliações) e as aulas
// do dia. Nada de dados de alunos: só contagens, datas e nomes de turma/componente.
// Regras: uma tentativa de login por execução; o navegador só acessa o SGE; nada é salvo em disco; o log só mostra números.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { pendenciasTurma, agendaDoDia, curto } from './regras.mjs';

const SGE = 'https://sge.seduc.to.pontoid.com.br/';
// o SGE e a biblioteca jQuery que a própria tela de login do SGE carrega do CDN do Google
const PERMITIDOS = ['sge.seduc.to.pontoid.com.br', 'ajax.googleapis.com'];
const { SGE_USUARIO, SGE_SENHA, GITHUB_TOKEN, GITHUB_REPOSITORY, NOME_NO_HORARIO } = process.env;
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
async function publicar(corpo, aviso) {
  const lista = await gh('/issues?state=all&per_page=50&creator=github-actions%5Bbot%5D');
  let it = lista.find(i => i.title === TITULO && !i.pull_request);
  if (!it) it = await gh('/issues', { method: 'POST', body: JSON.stringify({ title: TITULO, body: corpo }) });
  else await gh('/issues/' + it.number, { method: 'PATCH', body: JSON.stringify({ body: corpo, state: 'open' }) });
  await gh('/issues/' + it.number + '/comments', { method: 'POST', body: JSON.stringify({ body: aviso }) });
  console.log('issue atualizada: #' + it.number);
}

function montar(res, agenda, agora) {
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
  linhas.push('---', '_Robô do Painel do SGE · só leitura · roda de segunda a sábado às 18h._');
  return { corpo: linhas.join('\n'), aviso: total ? '🔔 ' + data + ': **' + total + (total === 1 ? ' pendência' : ' pendências') + '** no SGE — veja o resumo acima.' : '✅ ' + data + ': tudo em dia no SGE.' };
}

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
    await page.evaluate(ler('coletor.js'));
    const res = await page.waitForFunction(() => window.__SGE_RESULTADO || (window.__SGE_ERRO && { erro: window.__SGE_ERRO }), null, { timeout: 40 * 60 * 1000, polling: 5000 }).then(h => h.jsonValue());
    if (res.erro) throw new Error('coletor: ' + res.erro);
    await page.evaluate('window.__PROF = ' + JSON.stringify(NOME_NO_HORARIO || '') + ';\n' + ler('hoje.js'));
    const agenda = await page.waitForFunction(() => window.__HOJE, null, { timeout: 15 * 60 * 1000, polling: 5000 }).then(h => h.jsonValue()).catch(() => null);
    console.log('turmas:', res.escolas.reduce((n, e) => n + e.turmas.length, 0), '| aulas por semana:', Array.isArray(agenda) ? agenda.reduce((n, t) => n + t.horario.length, 0) : '?');
    const { corpo, aviso } = montar(res, Array.isArray(agenda) ? agenda : null, Date.now());
    await publicar(corpo, aviso);
    await page.locator('a', { hasText: /^\s*Sair\s*$/ }).first().click({ timeout: 5000 }).catch(() => {});
  }
} catch (e) {
  console.log('erro:', String(e && e.message || e).split('\n')[0].slice(0, 160));
  process.exitCode = 1;
} finally {
  await browser.close();
}
