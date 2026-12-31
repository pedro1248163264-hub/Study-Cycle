# Study Cycle

Site estático (HTML + CSS + JS puro, **sem build**) para organizar ciclos de estudo semanais, acompanhar o que você está estudando. Funciona offline depois da primeira visita e roda direto no GitHub Pages.

> Histórico de mudanças e decisões: [`CHANGELOG.md`](./CHANGELOG.md). Ao alterar o app (aqui ou em outro chat), registre lá uma entrada nova no topo.

## Telas

| Tela | Para quê |
|---|---|
| **Study Cycle** | Decide quanto e em que ordem estudar cada matéria no ciclo atual, com um orçamento semanal. |
| **Study Log** | O que você está estudando agora e onde parou (livro, vídeo, questões). |
| **Revisão** | Fila global com orçamento em minutos, exercícios individuais, tentativas com/sem ajuda, competências opcionais e SM-2 legado. |

As telas são independentes: nada nelas altera a alocação de horas do Study Cycle.

## Publicar (GitHub Pages)

1. Suba **todos** os arquivos desta pasta para a raiz de um repositório (mantendo `css/`, `js/`, `icons/`).
2. **Settings → Pages → Deploy from a branch →** `main` / `(root)`.
3. Em alguns minutos: `https://SEU_USUARIO.github.io/NOME_DO_REPOSITORIO/`.

Para atualizar o site depois, é só subir os arquivos alterados. **Não há mais número de versão para trocar**: com internet o app sempre busca a versão mais nova; sem internet usa a última cópia guardada.

## Estrutura

```
index.html          cabeçalho + <main id="screen"> + ordem dos scripts
css/styles.css      todo o visual (tema claro/escuro, componentes)
js/icons.js         ícones SVG
js/store.js         estado, IndexedDB, coleções (col.put/patch/remove), lista SYNCED
js/logic.js         cálculo do ciclo e SM-2 (funções puras)
js/learning-model.js eventos de tentativa e agenda piloto por competência
js/fsrs.js          FSRS opcional: motor, parâmetros base, otimizador pessoal e reagendamento
js/sync.js          sincronização Supabase (última alteração vence)
js/ocr.js           redimensionar imagem + OCR (Tesseract, baixado sob demanda)
js/math.js          gabarito com LaTeX/MathJax (KaTeX, baixado sob demanda)
js/ui.js            peças reutilizáveis: botões, cartões, filtros, abas, campos, bindForm
js/screens.js       as 3 telas
js/modals.js        todos os modais
js/main.js          ações (data-action), eventos, inicialização
sw.js               Service Worker (offline; rede primeiro)
supabase/pdf-storage.sql  bucket + políticas dos PDFs (rodar 1 vez no Supabase)
manifest.webmanifest  instalável como app (PWA)
```

## Como alterar (receitas)

- **Nova tela**: uma entrada em `SC.screens` (`screens.js`) — a aba aparece sozinha.
- **Novo modal**: uma entrada em `SC.modals` (`modals.js`); abra com `data-action="modal" data-modal="nome"` (+ `data-id`, etc.). Formulário = campos com `name` + `formActions()` + `bindForm()`.
- **Novo dado que precisa salvar/sincronizar**: acrescente a chave em `state` e em `SYNCED` (`store.js`). Só isso.
- **Nova ação de botão**: `data-action="remove|patch|set"` já cobrem excluir, alterar campos e trocar abas; algo especial vira uma entrada em `SC.actions` (`main.js`).
- **Novo arquivo em `js/`**: inclua no `index.html` (na ordem certa) **e** em `APP_FILES` no `sw.js`.

## Lógica

### Study Cycle
- **Horas por matéria**: reserva o mínimo por matéria quando ele cabe e divide o restante proporcionalmente a `dificuldade + conteúdo + importância`, pelo método do maior resto. A soma respeita o orçamento informado; se dados antigos deixarem o mínimo impossível, a divisão é ajustada ao total disponível e a tela avisa.
- **Sequência sugerida**: sempre a matéria com mais horas restantes, sem repetir a mesma duas vezes seguidas (salvo "horas seguidas" ou se for a única). Empate: a que está há mais tempo sem ser estudada. Regra opcional: máx. de matérias distintas numa faixa de X horas.
- **Horas seguidas**: o app lembra do bloco em andamento (ex.: bloco de 3h com 1h feita → mostra as 2h restantes).
- **Fim do ciclo**: o período é manual e aparece como “ciclo atual”. "Reiniciar ciclo" zera as horas concluídas (mantém matérias e histórico de "última vez estudada").

### Study Log
Nome, categoria (Livro/Vídeo/Questões), status ativo/concluído, matéria opcional. Campos de posição por categoria (capítulo+página / episódio+tempo / exercício). Registre unidade, ponto atual e duração manual opcional; as dez sessões recentes aparecem no histórico. Tocar em "Próxima matéria" mostra só os materiais ativos daquela matéria e oferece registro de progresso.

### Revisão
Questões sem competência explícita e exercícios de lista sem vínculo mantêm a recorrência SM-2 adaptada. Tentativas são eventos versionados; abrir o gabarito/resolução fica registrado, mas não marca ajuda automaticamente. O usuário escolhe “com ajuda” quando a consulta foi necessária para resolver; conferir a resposta depois de resolver pode ser marcado como “sem ajuda”.
- **Orçamento da tela Hoje**: cada exercício de lista e cada questão contam como uma unidade. A estimativa inicial é 3 minutos por unidade; o padrão considera 120 minutos totais por dia, reserva 60 para avançar conteúdo e limita revisão a 30 minutos (configuráveis). O limite por lista também vale na primeira revisão. Itens adiados continuam vencidos sem aumentar a meta de amanhã; **Continuar tudo** ignora os limites de forma explícita.
- **Listas de exercícios**: você informa nome, matéria (opcional) e vai **cadastrando os exercícios** (número, ou 23a para itens; resposta do gabarito opcional; “Revisar” marcado = entra na fila). Não há total: as linhas aparecem conforme você digita, em qualquer ordem e pulando números. Cada exercício tem sua própria revisão e histórico de resultados. Ao refazer, toque no número do exercício para percorrer: **errou** (vermelho, volta em **1 dia**) → **com dificuldade / ajuda** (laranja, **2 dias**) → **tranquilo** (verde: já feito e acertado, **5 dias**, espalhados em 4–6 dias na primeira vez); o próximo toque volta a “errou”. Abrir o gabarito não marca ajuda: o laranja é escolhido pelo usuário. O que ficar sem marca conta como tranquilo ao concluir. O progresso da revisão é salvo **automaticamente a cada alteração** — pode fechar e continuar depois, sem botão de salvar. Depois, cada exercício aumenta o próprio intervalo conforme seus acertos anteriores (teto de 180 dias). O **ritmo de revisão** pode ser afrouxado: em Configurações (padrão do app) ou em “Editar lista” (por lista). Errar sempre volta em 1 dia; a 1ª vez tranquila continua em 5 dias, mas no ritmo “Afrouxado” os acertos tranquilos passam a 8, 11, 14… dias e no “Muito afrouxado” a 10, 15, 20… (o médio muda de 2/3/4 para 3/4/5 ou 4/5/6). Questões não seguem esse ritmo. Cada lista também aceita uma competência opcional por exercício (`1: Equações; 2a: Equações`); exercícios sem vínculo continuam individuais. O atraso da lista não altera o cálculo SM-2 legado. Cada exercício pode ter **gabarito** (editando a lista ou direto na tela de refazer), por exercício (aparece para todo exercício que tem resposta). **A lista nunca sai do ciclo** — só você a exclui. Dá para anexar o **PDF da lista** (até 25 MB) e vê-lo no site, inclusive na hora de avaliar. O PDF vai para o **Supabase Storage** (bucket privado `list-pdfs`) e abre em qualquer aparelho (visualizador + abrir em outra aba + baixar). **Nada fica salvo no aparelho**: o PDF é baixado só para a tela e descartado ao fechar (precisa de internet para ver). Com a lista viajam só `pdf: { name, size, path }`. Setup único: rodar `supabase/pdf-storage.sql` no SQL Editor.
- **Gabarito com matemática**: escreva a resposta com `$...$` (ou `\(...\)`, `$$...$$`) — ou só um comando como `\frac` — e ela aparece formatada ao refazer a lista ou a questão. Ex.: `1: $\frac{1}{2}$; 2: \sqrt{3}`. Sem marcação, a resposta continua sendo texto normal. O renderizador (KaTeX) é baixado na primeira vez e fica em cache para uso offline.
- **Questões**: bookmark de questão (imagem e/ou texto); ao refazer: não consegui/errei, com ajuda/hesitei ou sem ajuda. O app registra que o gabarito/resolução foi aberto, mas isso não determina quando foi consultado: conferir depois de resolver não é ajuda. Marque “com ajuda/hesitei” se precisou da consulta para chegar à resposta. Questões podem ser ligadas manualmente a uma competência; variantes desse grupo alternam e usam uma agenda piloto de 1, 2, 3, 7, 14, 30, 60, 90 ou 180 dias. O domínio aparece como provisório após três problemas diferentes, tentativas em pelo menos três dias distintos distribuídos por sete dias ou mais e uma variante/contexto novo. Falhas reabrem a competência. Questões sem competência continuam no SM-2 e na graduação legada.
- **Tempo por tentativa**: nas questões e em exercícios abertos individualmente pela fila, o usuário pode informar segundos de resolução. O campo é opcional e não funciona como cronômetro; listas avaliadas em lote não atribuem uma duração a cada exercício.
- **Fila "Hoje"**: unidades selecionadas até o orçamento global, alternadas entre matérias; lista nunca aparece como um único pacote.
- **Imagens**: enunciado em imagem exige descrição alternativa ou transcrição; imagens de resolução também aceitam descrição.
- Rodadas de fixação do mesmo dia **não** devem ser registradas (decisão de uso).
- **OCR**: "Extrair texto da imagem" preenche o campo para você revisar (precisa de internet na 1ª vez).
- Revisão de **tópicos** (escada de domínio) foi removida no v15; dados antigos (`topicReviews`) continuam guardados, só sem tela.

### FSRS (opcional)
Em **Configurações → Algoritmo de revisão** dá para trocar o SM-2 pelo FSRS-6 (padrão continua SM-2). Cada exercício e questão passa a ter estabilidade e dificuldade próprias, recalculadas do histórico (`history[]`), e a próxima revisão cai quando a chance de lembrar chega à retenção escolhida (80–95%, padrão 90%). Notas: errou → Again (volta amanhã, sempre), com dificuldade/ajuda → Hard, tranquilo → Good. Teto de 180 dias. Itens ligados a competências continuam na agenda por competência; com o FSRS ligado o “ritmo” das listas não vale.
- **Parâmetros base**: o FSRS-6 oficial com 1ª revisão igual à do app (1 / 2 / 5 dias) e crescimento dos acertos calibrado para ficar perto do SM-2 antigo (5 → 12 → 26 → 54 → 104 → 180). O preset **oficial** (treinado em cartões do Anki) cresce bem mais rápido: 5 → 23 → 89.
- **Adaptação a você**: o botão “Adaptar ao meu histórico agora” (e o ajuste automático ao abrir o app, a cada ~40 revisões novas) otimiza os 21 pesos com as suas revisões — inclusive as antigas, do SM-2. Precisa de 60 revisões com intervalo ≥ 1 dia; os parâmetros ficam ancorados na base e só mudam se a previsão melhorar nas ~20% revisões mais recentes, que ficam fora do treino. Ao mudar parâmetros, retenção ou ligar o FSRS, os vencimentos são recalculados pelo histórico. Os campos `n`/`EF` do SM-2 continuam sendo atualizados, então dá para voltar ao SM-2 sem perder nada.

### Atalho que poupa tempo (v23)
- **Começar revisões** (Study Cycle, quando há algo vencido): abre a primeira revisão da fila de hoje e, ao concluir, já abre a seguinte, até acabar.

### Persistência e sincronização
Tudo é salvo automaticamente no **IndexedDB** do navegador (PDFs das listas não ficam no aparelho: vão para o Storage da nuvem) (e o app pede ao navegador para não apagá-lo). Em Configurações, **Exportar backup JSON** cria uma cópia com os dados e imagens; **Restaurar** valida o arquivo e arquiva os dados locais antes de substituir o estado. A mesma área permite recuperar uma cópia automática anterior neste navegador. PDFs privados continuam no Supabase. O botão de sincronizar (com senha) envia/recebe os dados pela nuvem pela regra existente de última alteração vence; a resolução de conflitos simultâneos ainda depende das RPCs do servidor, que não estão neste repositório. Imagens salvas viajam junto, então um banco com muitas imagens deixa a sincronização mais pesada.
