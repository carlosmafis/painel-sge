# 📋 Painel do SGE — robô para professores

Todo dia (segunda a sábado, 18h) este robô entra no **SGE da Seduc-TO** com o **seu** usuário, confere as suas
turmas e escreve um resumo numa issue chamada **“Painel do SGE”**, aqui mesmo no seu repositório:

- 📅 **as suas aulas do dia** (ou do próximo dia com aula), com o conteúdo do plano quinzenal para cada uma;
- 🏫 **por escola e por turma**, o que está pendente: aulas sem registro, dias sem frequência concluída, plano
  quinzenal faltando ou não enviado, alunos sem nota e avaliações não cadastradas no bimestre.

O GitHub avisa no seu celular quando o resumo chega.

> **Só leitura, se você não mudar nada.** Do jeito que vem, o robô não salva, não edita e não envia nada no SGE.
> Ele também não guarda nenhum dado de aluno: o resumo tem só contagens, datas e nomes de turma e componente.
>
> ✍️ **Opcional:** o robô também pode **registrar as aulas** que ficaram sem registro, usando o seu plano
> quinzenal. Você aprova uma por uma, marcando uma caixinha na issue. Veja [Registrar aulas](#️-registrar-aulas-opcional).

---

## Como montar (uns 10 minutos, uma vez só)

### 1. Crie a sua cópia — **privada**
1. Faça (ou entre na) sua conta em **github.com** e ligue a **verificação em duas etapas**
   (foto → Settings → Password and authentication). É ela que protege a sua senha do SGE.
2. Nesta página, toque em **Use this template → Create a new repository**.
3. Dê um nome (por exemplo `meu-painel-sge`), marque **Private** e toque em **Create repository**.

### 2. Guarde o seu usuário e a sua senha do SGE (só você vê)
1. No **seu** repositório: **Settings → Environments → New environment**, nome: `sge` → **Configure environment**.
2. Em **Deployment branches and tags**, escolha **Selected branches and tags** e adicione `main`.
3. Em **Environment secrets → Add environment secret**, crie:
   - `SGE_USUARIO` — o seu usuário do SGE
   - `SGE_SENHA` — a sua senha do SGE

Depois de salvo, **ninguém** consegue ler um segredo — nem você, nem quem abrir o repositório. Dá só para trocar ou apagar.

### 3. Ligue e teste
1. Aba **Actions** → se aparecer um aviso, toque em **I understand my workflows, go ahead and enable them**.
2. **Painel do SGE → Run workflow → Run workflow.**
3. Em uns 10 minutos aparece a issue **“Painel do SGE”** na aba **Issues**.

### 4. Receba o aviso no celular
1. Instale o app **GitHub** e entre na sua conta.
2. No seu repositório: **Watch → All Activity**. Pronto: todo dia chega o aviso com o total de pendências.

---

## ✍️ Registrar aulas (opcional)

Vem **desligado**. Quando você liga, o robô olha as aulas dos últimos 21 dias (e as de hoje) que **têm plano
quinzenal** e ainda **não têm registro**. Para cada uma, ele prepara o registro com o conteúdo do plano
(os conteúdos da quinzena são distribuídos pelas aulas, em ordem) e as habilidades do plano.

**Para ligar:** **Settings → Secrets and variables → Actions → Variables → New repository variable**,
nome `AUTOMACAO`, e um destes valores:

| Valor | O que acontece |
|---|---|
| `desligada` (ou sem a variável) | Só aponta as pendências. Não grava nada. |
| `aprovar` ✅ recomendado | As aulas preparadas aparecem na issue com uma **caixinha**. Você marca as que quer (dá pelo app do GitHub no celular) e, em uns 10 minutos, o robô registra só essas e troca a linha por **✅ registrada no SGE** ou **⚠️ não registrei: motivo**. |
| `automatico` | Registra sozinho todo dia e lista na issue o que fez. Use só depois de conferir que os registros estão saindo do jeito que você quer. |

Opcional: variável `ATIVIDADES_PADRAO` com o texto do campo **Atividades/Observações**
(se não criar, vai *“Aula expositiva e dialogada.”*).

**Cuidados**
- Só vale a caixinha marcada **pelo dono do repositório**. Marcação de outra pessoa é ignorada.
- O robô registra **o que está no plano**. Se a aula foi diferente (prova, evento, falta), **não marque** e registre à mão.
- Ele não mexe em frequência, notas, planos nem avaliações. Também não apaga nem edita registros já feitos.
- Turmas cujo plano não tem uma lista de conteúdos aparecem só como aviso (⚠️), sem caixinha.
- Confira de vez em quando no SGE. O registro é seu, e a responsabilidade pelo que fica lá também.

---

## 🤖 IA para escrever os planos quinzenais (opcional)

Com a gravação ligada (`AUTOMACAO` = `aprovar` ou `automatico`), você pode ligar também a **IA**. Ela lê o seu
**Plano de Curso do semestre** no SGE e os seus dois últimos planos quinzenais, e escreve o plano da quinzena atual e
da próxima que ainda estiverem sem plano: competências, habilidades (só as que você marcou no plano de curso),
objetivos, conteúdos (um por aula), metodologias, recursos, avaliação, referências e observações, no seu estilo.
Depois, as aulas são registradas a partir desses planos, como na seção acima.

- Em `aprovar`: cada plano aparece na issue com **"ver o plano"** e uma caixinha. Você confere, marca e o robô cadastra.
- Em `automatico`: cadastra sozinho e lista na issue o que fez.

**A IA usa a sua assinatura do Claude** (Pro, Max ou superior), sem chave de API paga à parte. Para ligar:

1. No computador, instale o Claude Code:
   - Windows (PowerShell): `irm https://claude.ai/install.ps1 | iex`
   - Mac ou Linux: `curl -fsSL https://claude.ai/install.sh | bash`
2. Rode `claude setup-token`, entre com a sua conta do Claude e copie o token que aparecer.
3. No seu repositório: **Settings → Environments → sge → Add environment secret**, nome
   `CLAUDE_CODE_OAUTH_TOKEN`, e cole o token.

Para desligar a IA, apague esse segredo.

**Cuidados**
- O token é **seu e pessoal**: use só no seu repositório. Não compartilhe com colegas: cada um cria o próprio.
- O uso conta nos limites do seu plano do Claude (o robô faz poucos pedidos por dia).
- A IA **não tem acesso a nada além do texto do pedido** (não lê arquivos, não roda comandos, não navega). Para ela vão só os seus planos, a turma e o componente; **nada de aluno**.
- Confira os primeiros planos. O plano cadastrado é seu, e a responsabilidade pelo que fica no SGE também.

---

## Perguntas comuns

**O robô errou quem é o professor nas “aulas do dia”.** Ele descobre sozinho pelo nome que aparece no horário de
todas as suas turmas. Se errar: **Settings → Secrets and variables → Actions → Variables → New repository variable**,
nome `NOME_NO_HORARIO`, valor = o seu nome como aparece no horário do SGE (por exemplo `MARIA DA SILVA`).

**Mudou de escola ou de turmas?** Não precisa fazer nada: o robô lê a sua lista de turmas no SGE a cada execução.

**Quero parar.** Aba **Actions → Painel do SGE → ⋯ → Disable workflow**. Para voltar, **Enable workflow**.

**Trocou a senha do SGE?** Atualize o segredo `SGE_SENHA` (passo 2). Se o login falhar, a issue avisa
“Não consegui entrar no SGE” e o robô não tenta de novo no mesmo dia, para não bloquear a sua conta.

**Desconfiou de algo?** Troque a senha no SGE e no segredo, e desligue o robô.

---

## Segurança — como foi feito
- O repositório é **seu e privado**; o usuário e a senha ficam como segredos de um ambiente que só o branch `main` usa.
- O robô tem permissão só para **ler o próprio código** e **escrever na issue** do painel.
- Registrar aulas e cadastrar planos só acontece se você criar a variável `AUTOMACAO`; a IA, só com o segredo `CLAUDE_CODE_OAUTH_TOKEN`. No modo `aprovar`, o robô só roda quando
  **o dono** edita a issue “Painel do SGE” e há caixinha marcada.
- O navegador do robô só acessa o SGE (e o jQuery que a tela de login do SGE carrega do Google). Todo o resto é bloqueado.
- Uma tentativa de login por dia; nada salvo em disco; sem prints; o registro do robô só mostra números.
- As peças de fora são só o Playwright (navegador automático, versão fixa) e as ações oficiais do GitHub, travadas numa versão.

## Antes de usar
Este robô é uma ferramenta pessoal e gratuita: **cada professor usa com a própria conta e sob a própria responsabilidade**.
Confira as regras de uso do SGE da sua rede. Ele não tem ligação com a Seduc-TO nem com a PontoiD.

---

Feito por **Prof. Carlos Adriano** · [carlosmafis.com.br](https://www.carlosmafis.com.br) · Instagram [@carlosmafis](https://instagram.com/carlosmafis)
