// IA do robô: o Claude Code rodando com a assinatura do Carlos (segredo CLAUDE_CODE_OAUTH_TOKEN, criado por ele).
// Só texto: a IA não tem ferramentas (não lê arquivos, não roda comandos, não acessa a internet). Recebe o plano de
// curso e os planos anteriores (conteúdo do professor, nada de aluno) e devolve o plano novo em JSON.
import { spawnSync } from 'node:child_process';

export const temIA = () => !!process.env.CLAUDE_CODE_OAUTH_TOKEN;


export function perguntar(prompt, { tempo = 240000 } = {}) {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, CLAUDE_CODE_OAUTH_TOKEN: process.env.CLAUDE_CODE_OAUTH_TOKEN, DISABLE_TELEMETRY: '1', DISABLE_AUTOUPDATER: '1' };
  const r = spawnSync('claude', ['-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config'], {   // nenhuma ferramenta: só lê o pedido e responde
    input: prompt, encoding: 'utf8', timeout: tempo, env, maxBuffer: 8 * 1024 * 1024 });
  if (r.error) throw new Error('IA não respondeu: ' + String(r.error.message).slice(0, 120));
  let saida;
  try { saida = JSON.parse(r.stdout); } catch { throw new Error('IA: resposta estranha (' + String(r.stderr || r.stdout).replace(/\s+/g, ' ').slice(0, 160) + ')'); }
  if (saida.is_error) throw new Error('IA: ' + String(saida.result || saida.subtype).slice(0, 160));
  const txt = String(saida.result || '');
  const m = /```(?:json)?\s*([\s\S]*?)```/.exec(txt);
  const bruto = m ? m[1] : txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1);
  return JSON.parse(bruto);
}

/** Monta o pedido do plano quinzenal a partir do plano de curso e dos dois últimos quinzenais. */
export function pedidoPlano(item, periodo, prof = 'Carlos Adriano (Matemática e Física, ensino médio, rede estadual do Tocantins)') {
  const curso = item.curso || {};
  const ant = (item.anteriores || []).map(a => `### ${a.periodo}\n` + Object.entries(a).filter(([k]) => k !== 'periodo').map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join('; ') : v}`).join('\n')).join('\n\n');
  const aulas = Math.max(1, Math.round((item.aulasPorSemana || 2) * 2));
  return `Você é o assistente de planejamento do(a) professor(a) ${prof}.
Escreva o PLANO QUINZENAL (Plano de Aula no SGE) da turma ${item.turma}, componente ${item.componente}, período "${periodo.texto}".
A turma tem ${item.aulasPorSemana || '?'} aula(s) por semana deste componente: cerca de ${aulas} aulas na quinzena.

Siga o PLANO DE CURSO do semestre (é a fonte do conteúdo) e continue a sequência dos planos anteriores, no mesmo estilo e tamanho.
Não repita o conteúdo já dado; avance para o próximo item do plano de curso. Se o semestre estiver terminando, faça revisão e recuperação.

## Plano de curso do semestre
${Object.entries(curso).map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.join('; ') : v}`).join('\n')}

## Últimos planos quinzenais (modelo de estilo e sequência)
${ant || '(nenhum ainda: é o primeiro do semestre)'}

## Responda só com um JSON, sem nada antes ou depois, neste formato:
{
  "competenciasGerais": [números de 1 a 10],
  "competenciasEspecificas": [números de 1 a 5],
  "unidadeTematica": "texto curto",
  "habilidades": ["códigos EM13... escolhidos entre os marcados no plano de curso"],
  "objetivos": "uma frase, como nos anteriores",
  "conteudos": "UM conteúdo por linha, na ordem das aulas, exatamente ${aulas} linhas (cada linha vira o registro de uma aula)",
  "metodologias": "texto",
  "recursos": "texto",
  "avaliacao": "texto",
  "referencias": "texto",
  "observacoes": "texto curto"
}`;
}
