# Auditoria de produto e plano de evolução — Study Cycle

**Data da auditoria:** 13 de dezembro de 2026  
**Revisão analisada:** branch `main`, commit `ebd5267`  
**Escopo original:** auditoria e plano de evolução. Em 14 de dezembro de 2026, o pedido foi ampliado para implementar o plano no workspace. O estado desta implementação e o que falta estão registrados na seção **Status de execução** ao final.  
**Método:** leitura estática do código, README, changelog e SQL incluído no repositório; revisão de literatura publicada. Na investigação posterior da tela vazia, a versão publicada não pôde ser aberta pelas ferramentas disponíveis. A checagem de sintaxe dos arquivos JavaScript encontrou e permitiu corrigir erros em `screens.js` e `learning-model.js`; não há suíte de testes ou comando de build no repositório, e os fluxos não foram executados em navegador.

> As seções A–H descrevem o diagnóstico e os requisitos da auditoria inicial. Para saber o que já foi feito e o que continua pendente, use a seção **Status de execução**; as recomendações originais permanecem aqui como referência de escopo.

## Resumo executivo

O Study Cycle já resolve bem quatro tarefas concretas: distribuir horas entre matérias, guardar o ponto atual de materiais, voltar a listas e questões em datas futuras e registrar resultados de simulados. A implementação é uma PWA pequena, sem etapa de build, com persistência local, modo offline, autosalvamento e uma interface organizada em quatro telas.

O limite principal é de modelo de aprendizagem. A agenda atual estima a próxima data a partir do resultado que a pessoa marca para uma questão ou para um exercício específico. Ela não mede se a pessoa consegue resolver outro problema que exige a mesma habilidade. Assim, a agenda é um controle de repetição de itens, não uma medida de domínio de competências.

Há também dois riscos práticos imediatos. Primeiro, o limite é aplicado a cada lista, e a primeira revisão ignora esse limite; a fila diária conta uma lista inteira como um item, mesmo quando ela contém muitos exercícios. Segundo, a sincronização escolhe uma cópia completa dos dados usando o horário da última alteração. Duas alterações próximas em aparelhos diferentes podem apagar uma à outra; o código e as políticas RPC que determinam o comportamento do servidor não estão no repositório.

**Recomendação:** proteger os dados e limitar a carga diária primeiro; depois introduzir registro de tentativas e competência de forma gradual, preservando as questões individuais e o histórico existentes. Manter o SM-2 atual como referência para repetição da mesma questão e não apresentá-lo como um algoritmo validado para aquisição de habilidade matemática. Liberar qualquer nova agenda como hipótese observável, medir retenção tardia e acerto em problemas diferentes e ajustar com dados.

### Achados prioritários

| Prioridade | Achado | Consequência |
|---|---|---|
| P0 | A sincronização substitui um estado inteiro por outro usando timestamps; não foi possível auditar as RPCs do servidor nem recuperação de versões. | Risco de perda silenciosa de alterações em caso de edição simultânea, relógios divergentes ou erro operacional. |
| P0 | O limite diário de exercícios é por lista; a primeira revisão percorre todos os exercícios; não há orçamento global por tempo ou itens. | A carga real pode exceder muito o que a tela sugere e impedir a continuidade. |
| P1 | O agendamento conhece item e autoavaliação, mas não habilidade, variante, uso de dica nem resolução mostrada. | Repetir a mesma resposta pode parecer domínio; o app não mede transferência. |
| P1 | “Total de horas semanais” pode ser excedido pela regra de mínimo por matéria; o ciclo também depende de reinício manual. | Alocação e rótulo podem não corresponder ao calendário real da pessoa. |
| P1 | O percentual de um simulado é comparado ao simulado anterior sem demonstrar que prova, fase ou escopo sejam comparáveis. | Uma variação em pontos percentuais pode parecer progresso ou regressão sem base suficiente. |
| P1 | O formulário define a data com UTC via `toISOString()`. | Em certos horários locais, a data inicial pode aparecer um dia adiante. |

## A. Diagnóstico geral

### O que existe hoje

- Aplicativo estático em HTML, CSS e JavaScript, sem empacotador ou framework.
- Navegação em quatro áreas: **Study Cycle**, **Study Log**, **Revisão** e **Simulados**.
- Estado principal em IndexedDB; cópia sincronizável como um objeto completo. A senha de sincronização é guardada no localStorage.
- Listas de exercícios com questões numeradas, gabarito opcional, histórico por exercício, PDF privado no Supabase e revisão retomável.
- Questões salvas individualmente com texto ou imagem, OCR sob demanda e resolução opcional.
- Agenda de revisão baseada em uma adaptação de SM-2; filas de listas e de questões usam os mesmos conceitos gerais, mas não exatamente as mesmas regras.
- Service worker com cache local, fontes e bibliotecas externas carregadas sob demanda e suporte de instalação como PWA.

### Pontos fortes

1. **Baixo custo de manutenção e publicação.** Não há cadeia de build, e a ordem de scripts está explícita em [index.html](index.html). Os módulos são pequenos IIFEs sob o namespace global SC.
2. **Persistência local e autosalvamento.** O estado principal usa IndexedDB e a revisão de listas guarda o progresso a cada marcação. A gravação espera o fim da transação e expõe erro de armazenamento na interface.
3. **Unidade por exercício.** Em listas, cada número ou item tem data, intervalo e histórico próprios, em vez de tratar toda a lista como uma repetição indivisível.
4. **Boa continuidade de interface.** O fluxo de revisão abre o próximo item da fila; os modais têm foco inicial, retorno de foco e contenção de Tab; há estilos de foco visível e suporte a redução de movimento.
5. **Histórico de decisões útil.** O README explica limites e comportamento real, e o changelog registra correções importantes. Isso diminui o risco de uma implementação futura contradizer regras existentes sem perceber.

### Limites e incertezas

- Esta foi uma auditoria de código, não um teste de uso. A disponibilidade do navegador de inspeção estava indisponível; portanto, aparência, leitura em celular, fluxo com teclado e textos em produção precisam de validação posterior em execução.
- O repositório não contém os corpos das RPCs `get_app_state`, `set_app_state`, `claim_sync_code` e `sync_code_exists`, nem o schema de `app_state`. Não é possível afirmar como senha, tentativas, backup, concorrência e rate limiting são tratados no servidor.
- Não há arquivos de teste, package.json ou configuração de build. Nenhum teste foi executado nesta auditoria.
- As métricas atuais refletem registros, marcações e datas planejadas. Sem tentativas em problemas variados e testes tardios, não demonstram retenção nem domínio.

### Fatos, hipóteses e recomendações

- **Fato:** significa comportamento observado nos arquivos revisados.
- **Hipótese:** indica impacto provável, que precisa ser confirmado com pessoas usando o produto.
- **Recomendação:** descreve uma mudança proposta, ainda não implementada.

## B. Auditoria tela por tela

| Tela / elemento atual | Problema observado | Mudança recomendada | Justificativa | Prioridade |
|---|---|---|---|---|
| **Study Cycle — alocação semanal**. Distribui horas pelo maior resto usando dificuldade, conteúdo e importância; aplica o mínimo depois da distribuição. | **Fato:** a validação verifica se a soma dos mínimos cabe nas horas disponíveis, mas o piso aplicado depois pode elevar a soma final. Exemplo: 10 h, 3 matérias, mínimo 2 h e pesos 100:1:1 podem resultar em 10 + 2 + 2 = 14 h. O README declara que esse excesso é proposital, mas o campo continua se chamando “Total de horas semanais”. | Exibir o total efetivamente alocado e o excedente; preferencialmente distribuir dentro de um orçamento que sempre feche, respeitando mínimos somente se todos couberem. Se a pessoa quiser exceder o total, pedir que escolha isso de forma explícita. | Horas disponíveis são um orçamento escasso; uma agenda que o excede precisa deixar isso claro e permitir a correção. | P1 |
| **Study Cycle — período “desta semana”**. Ciclo concluído é reiniciado manualmente. | **Fato:** não existe intervalo de semana nem reset por data associado à distribuição. Reiniciar também zera as horas concluídas, de modo que o card representa um ciclo manual, não uma semana observada. | Chamar de “ciclo atual” enquanto for manual. Em uma etapa posterior, oferecer períodos de calendário configuráveis e arquivar o fechamento de cada período sem apagar histórico. | O rótulo deve descrever o que o app realmente controla. Um início de semana não deve apagar dados ou redefinir a revisão. | P1 |
| **Study Cycle — próxima matéria e cartões**. Mostra sequência sugerida, progresso e ações por matéria. | **Fato:** o ciclo recomenda matéria, mas não propõe a próxima unidade de conteúdo nem cruza a posição do Study Log com a meta semanal. | Acrescentar um passo opcional e curto: “continuar este material em [capítulo/página]” ou “avançar para [unidade]”. Manter a pessoa no controle da meta. | Conecta plano a progresso real e reduz o trabalho de decidir a próxima ação. | P2 |
| **Study Log**. Registros ativos/concluídos por livro, vídeo ou questões; posição é escrita manualmente. | **Fato:** guarda o ponto indicado pela pessoa, mas não registra sessão de estudo, data da última atualização ou uma conclusão verificável. “Ativo” não significa que houve estudo recentemente. | Separar material ativo de sessão de estudo. Adicionar ação breve de progresso (unidade concluída e posição opcional) e timestamp; não transformar navegação em cronômetro obrigatório. | Diferencia intenção, continuidade e tempo efetivamente registrado. Evita usar “ativo” como evidência de avanço. | P1 |
| **Revisão — listas e primeira sessão**. Lista tem limite diário, padrão 10; itens errados aparecem antes. | **Fato:** `listDue` retorna todos os exercícios na primeira revisão, mesmo acima do limite. Depois, o limite é por lista. | Aplicar o limite também ao primeiro acesso. Criar limite global por minutos ou por exercícios e mostrar a quantidade e o tempo provável antes de começar. Permitir escolher “continuar tudo” de forma deliberada. | Não surpreender com uma sessão longa protege continuidade. O limite por lista não protege contra várias listas vencidas no mesmo dia. | P0 |
| **Revisão — contador Hoje**. Intercala linhas de lista e questões por matéria. | **Fato:** a fila tem uma linha por lista vencida e uma por questão individual; uma lista com 30 exercícios pode aparecer como um pacote. O contador, portanto, não representa o número de exercícios ou minutos. | Exibir pelo menos três valores: habilidades/itens selecionados, minutos estimados e itens que continuarão pendentes. Nunca somar “uma lista” como se tivesse o mesmo custo de uma questão. | Torna a carga legível e permite priorização global. | P0 |
| **Revisão — nota da tentativa**. A pessoa marca errei, difícil ou fácil; deixar sem marca também resulta em fácil. | **Fato:** não se distingue acerto sem ajuda, com dica, após consulta ao gabarito ou após leitura da resolução. Não há vínculo entre exercícios que medem a mesma habilidade. | Usar três resultados compreensíveis: não consegui/errei; acertei com ajuda ou grande hesitação; acertei sem ajuda. Detectar abertura do gabarito e da resolução quando possível. Registrar a variante usada. Confiança e tempo devem ser opcionais. | Uma nota de facilidade não informa se houve recuperação autônoma. O estado de uma habilidade deve reunir evidências de questões diferentes. | P1 |
| **Revisão — “graduar” questão**. Questão sai da fila ativa após quatro resultados positivos; “difícil” também conta como acerto. | **Fato:** quatro acertos da mesma questão podem graduá-la, sem exigir outro problema, intervalo mínimo ou evidência de retenção tardia. Listas não têm graduação. | Tornar a graduação estado da competência, não exclusão da fila do item. Exigir tentativas sem ajuda em problemas diferentes e um teste tardio; manter item reativável em caso de falha. Definir os limiares como critérios-piloto, não como padrão científico universal. | A resposta de um item repetido pode ser lembrada sem que a estratégia seja recuperada. | P1 |
| **Revisão — organização da fila**. Hoje alterna itens por matéria. | **Fato:** alternar matérias não é, por si só, a prática intercalada de estratégias semelhantes estudada na pesquisa. | Após alguma aquisição inicial, misturar problemas de habilidades próximas quando a intenção for escolher qual estratégia se aplica. Para conteúdo novo ou muito difícil, começar com exemplos guiados e prática concentrada; introduzir mistura gradualmente. | Interleaving diz respeito a alternar conceitos/procedimentos relacionados, não simplesmente alternar disciplinas. | P1 |
| **Simulados — registro e comparação**. Registra nome, data, tempo opcional e acertos por matéria; mostra variação bruta contra o simulado anterior. | **Fato:** não há sessão cronometrada, identificação estruturada de prova/fase/ano ou ajuste por dificuldade e cobertura. Dois totais percentuais podem não ser comparáveis. A tela descreve prova cronometrada, mas o formulário só aceita minutos preenchidos manualmente. | Registrar prova, fase, fonte/ano, matérias e tempo real opcional; comparar o mesmo tipo/fase. Se os testes não forem comparáveis, exibir percentuais por matéria e a ressalva, sem anunciar avanço global. Sessão cronometrada pode ser uma fase futura. | Evita atribuir ao estudo uma diferença que pode ser explicada pelo exame. | P1 |
| **Simulados — data inicial**. Campo date preenchido com `new Date().toISOString().slice(0, 10)`. | **Fato:** a conversão usa UTC; no horário local, perto da virada do dia, o valor inicial pode avançar ou retroceder uma data. | Construir o valor do campo com ano, mês e dia locais; manter a data salva em formato de calendário sem conversão acidental por fuso. | Corrige erro de entrada reproduzível em fusos diferentes. | P1 |
| **Acessibilidade transversal**. Modais usam `role=dialog`, `aria-modal`, foco inicial e contenção de foco. | **Fato:** o texto de erro do formulário não é uma região viva e o toast não anuncia a mensagem por `aria-live`. Imagem que pode conter o enunciado de uma questão recebe `alt=""`, que a classifica como decorativa. | Anunciar erros e confirmações com regiões vivas; relacionar erro ao campo; dar ao enunciado de imagem descrição alternativa ou transcrição editável; verificar leitura com leitor de tela. Garantir que o conteúdo atrás do modal não receba foco nem seja exposto durante a abertura. | Questões somente em imagem podem não ser resolvíveis por leitor de tela. O estado da interface não deve depender apenas de cor, toast visual ou foco de teclado. | P1 |

## C. Produto ideal

### Princípio do produto

O produto deve ajudar a pessoa a avançar conteúdo e a recuperar competências quando elas voltarem a ser necessárias. A revisão tem valor quando ocupa uma parte sustentável do estudo e melhora o desempenho em problemas futuros; a quantidade de itens concluídos não é o objetivo final.

### Fluxo ideal

1. **Planejar:** definir horas disponíveis e prioridade das matérias. O total alocado deve caber no orçamento mostrado.
2. **Avançar conteúdo:** abrir o material do ponto salvo e registrar unidades concluídas, sem exigir cronômetro.
3. **Praticar:** ao aprender algo novo, começar com instrução/exemplo se necessário; usar prática concentrada para entender procedimento antes de cobrar discriminação entre métodos.
4. **Recuperar depois:** selecionar habilidades que vencem e problemas representativos, respeitando o limite diário escolhido.
5. **Variar:** usar outro problema da mesma competência para testar estratégia e, depois, problemas mistos de competências semelhantes.
6. **Diagnosticar:** realizar simulados comparáveis e provas tardias sem ajuda; erros devem revelar tópico e próxima ação.
7. **Adaptar:** usar histórico de resultados e disponibilidade para rever a carga; não criar dívida ilimitada quando a pessoa perder um dia.

### Unidades distintas

- **Questão de resposta factual:** a própria questão pode ser unidade adequada; o objetivo é recuperar a resposta após atraso.
- **Problema procedural:** a unidade é uma competência/procedimento, sustentada por várias questões ou variantes. O agendador escolhe uma questão que a represente.
- **Problema aplicado:** a unidade deve incluir contexto ou transferência; acertar uma questão familiar não equivale a domínio.
- **Sessão de estudo:** registro de duração/posição é atividade. Não deve ser confundido com acerto, retenção ou domínio.

### Experiência de Hoje

Hoje deve responder sem ambiguidade:

- O que vence e por quê?
- Quantos minutos isso deve levar?
- O que cabe no limite da pessoa hoje?
- O que ficará para depois?
- Quanto tempo fica reservado para avançar conteúdo?

Falhar um dia não deve dobrar a carga de amanhã. Se a previsão de revisão ultrapassar de forma recorrente o orçamento, o sistema reduz a entrada de novas habilidades ou permite adiar itens de menor prioridade; não converte todo atraso em obrigação adicional.

### Proteção de confiança

Dar opção de exportar e restaurar uma cópia local antes de migrações, resolução explícita de conflitos de sincronização, horário de alteração independente do relógio do cliente e histórico de versões recuperáveis. Informar que o texto de estudo pode ser enviado ao Supabase quando a pessoa usa sincronização; não registrar segredo em log nem incluir chave pública ou credenciais no relatório.

## D. Modelo de revisão espaçada para exercícios

### D.1 Evidência e limites do que ela permite afirmar

| Evidência | Resultado relevante | Como aplicar com cautela |
|---|---|---|
| Meta-análise em salas de aula autênticas, 53 estudos, 7.303 estudantes, publicada em 2026. | Efeitos médios: prática de recuperação \(g=0,37\), espaçamento \(g=0,20\), interleaving \(g=0,40\). Há moderadores e heterogeneidade. | Evidência favorável a estratégias distribuídas e variadas em contexto escolar, mas a média não escolhe um intervalo universal nem garante o mesmo efeito para adultos em preparação individual. |
| Meta-análise de aprendizagem matemática, 27 estudos e 53 tamanhos de efeito. | Espaçamento versus prática concentrada: \(g=0,28\). Testagem versus releitura: média \(g=0,18\), com intervalo de confiança incluindo zero em apenas sete estudos. | Espaçamento tem apoio modesto em matemática; benefício geral de recuperação por teste em matemática ainda não é conclusivo. |
| Estudo de procedimentos de permutação com estudantes universitários. | Não encontrou efeito robusto de espaçamento ou do intervalo entre sessões nas condições testadas. | Demonstra que tipo de tarefa, distribuição e teste importam. Não invalida a meta-análise nem permite extrapolar para todo exercício. |
| Meta-análise sobre prática intercalada em matemática escolar. | Misturar procedimentos relacionados pode ajudar o estudante a identificar qual estratégia usar, em comparação com blocos de um só tipo. | Não confundir intercalar procedimentos comparáveis com alternar matérias sem relação. Estudo escolar não valida automaticamente uma fila de preparação para vestibular. |
| Pesquisa sobre intervalo ótimo de retenção de fatos. | O melhor intervalo inicial muda com o período em que a pessoa precisa lembrar do conteúdo; não há um único espaçamento ótimo para todos os objetivos. | A agenda deve perguntar ou inferir horizonte de prova e permitir ajuste. Uma sequência fixa é uma política inicial, não uma constante natural. |
| Meta-análise sobre transferência da prática de teste. | O ganho de transferência depende da semelhança entre treino e teste; transferência para material novo não é garantida. | Registrar se a tentativa foi o mesmo enunciado, variante ou aplicação inédita. Não usar repetição do mesmo item como prova de transferência. |
| Documentação do FSRS no Anki. | FSRS estima retenção e carga usando histórico de revisão de cartões; parâmetros e retenção desejada afetam o trabalho diário. A própria documentação trata de cartões de memória. | Pode servir como comparador para questões factuais, mas não deve ser transplantado como solução comprovada para problemas matemáticos compostos. |

Fontes e escopo estão detalhados em [Referências](#referências). A evidência dá suporte a uma direção de produto — prática espaçada, recuperação ativa, feedback e variação — mas não identifica os parâmetros de uma política para as questões específicas deste app.

### D.2 O que é diferente no Study Cycle

O cálculo de SM-2 que está em [js/logic.js](js/logic.js) agenda a mesma questão ou chave de exercício conforme uma nota de 1, 3 ou 5. A resposta errada volta em um dia; o primeiro resultado “fácil” em cinco dias; acertos seguintes ampliam o intervalo por facilidade. Questões saem da fila após quatro avaliações positivas. Em listas, há ritmo apertado, afrouxado e muito afrouxado; o ritmo afrouxado usa alguns incrementos lineares.

Esse cálculo é claro e testável como regra de agenda, mas tem quatro limites educacionais:

1. **A unidade de memória não é necessariamente a unidade da habilidade.** Resolver de novo o item 7 pode recuperar a resposta do item 7, sem testar outro problema que exija o mesmo procedimento.
2. **Resultado autorrelatado é ruidoso.** “Fácil” pode significar saber fazer, lembrar a resposta, ter visto o gabarito ou apenas reconhecer o enunciado.
3. **Ausência de auxílio não é registrada.** O app mostra o gabarito/resolução, mas o histórico não informa se a pessoa consultou antes de avaliar.
4. **A fila não representa custo.** Uma lista é uma linha na fila mesmo quando sua revisão inclui muitos exercícios.

O relatório não recomenda substituir SM-2 por FSRS nem inventar uma “curva de esquecimento matemática” sem validação. A proposta abaixo é uma política inicial explícita, barata e comparável, não uma alegação de intervalo cientificamente ótimo.

### D.3 Unidade, dados e variáveis

Separar três entidades lógicas:

1. **Competência (skill):** capacidade que se quer recuperar, por exemplo “resolver equações quadráticas por fatoração”. Tem matéria, nome, importância escolhida, situação ativa/pausada, nível provisório e data-alvo de retenção, se conhecida.
2. **Problema/variante:** questão concreta de uma lista ou banco, com origem e vínculo opcional a uma ou mais competências. Uma questão sem vínculo é tratada como unidade individual, sem presumir competência compartilhada.
3. **Tentativa (evento imutável):** horário, unidade, questão usada, se era o mesmo problema/variante/novo contexto, resultado, ajuda usada, tempo ativo se disponível e versão do agendador.

Campos mínimos recomendados:

| Dado | Tipo / valores | Obrigatório? | Uso |
|---|---|---:|---|
| `skillId` | ID local estável | Sim quando houver competência; caso contrário, ID próprio do item | Agregar desempenho sem misturar competências por matéria. |
| `exerciseRef` | Tipo, ID da lista e chave, ou ID da questão | Sim | Saber que problema sustentou a avaliação. |
| `attemptedAt` | Timestamp UTC válido | Sim | Calcular atraso e resultado temporal. |
| `outcome` | `fail`, `assisted`, `independent` | Sim | Distinguir falha, acerto com suporte e acerto sem ajuda. |
| `representation` | `same`, `variant`, `novel`, `mixed` | Sim, com padrão explícito | Medir se a pessoa resolveu o mesmo enunciado ou transferiu para outro. |
| `solutionShown`, `hintUsed` | Booleano | Se o app sabe que aconteceu | Impedir que tentativa após resposta seja confundida com recuperação autônoma. |
| `activeSeconds` | Número não negativo ou nulo | Não | Estimar orçamento quando a pessoa habilitar cronômetro ativo; não pressionar por velocidade. |
| `confidence` | 1–3 ou nulo | Não | Investigar calibração entre confiança e resultado; evitar pergunta obrigatória em cada exercício. |
| `schedulerVersion` | Texto/inteiro | Sim | Recalcular e comparar agenda sem interpretar histórico com uma regra nova. |

O evento deve ser append-only durante a primeira versão. O estado da agenda (etapa, próxima data, falhas) é uma projeção reconstruível do histórico e dos metadados, não a única cópia da evidência. Não armazenar imagem ou texto da questão novamente dentro do evento.

### D.4 Política inicial proposta

Esta tabela é uma configuração-piloto simples, não um intervalo deduzido de meta-análise. Deve ser comparada ao agendador atual e reavaliada com tentativas tardias.

| Resultado avaliado | Regra-piloto para a próxima tentativa da competência | Como escolher o exercício |
|---|---|---|
| Errou, não conseguiu ou consultou a solução antes de responder | Fazer correção/ensino agora se a pessoa quiser; nova recuperação agendada para 1 dia. Etapa volta a “não demonstrada”. | Não contar outra leitura da solução como sucesso. Próxima tentativa deve usar problema diferente quando existir. |
| Acertou com dica ou hesitação importante | Agendar em 2 dias; não avançar a etapa de retenção. Se houver histórico de etapa alta, recuar uma etapa. | Preferir variante do mesmo procedimento, sem revelar resposta antecipadamente. |
| Acertou sem ajuda | Avançar uma etapa e agendar nos intervalos-piloto 3, 7, 14, 30, 60, 90 e 180 dias, com teto configurável. | Selecionar uma variante ainda não usada recentemente; depois, misturar procedimento semelhante se já houve prática inicial suficiente. |

Definição operacional de etapa: nova competência começa em etapa \(-1\). Um acerto independente avança para etapa 0 e agenda três dias. Cada acerto independente subsequente avança uma posição na tabela. Falha retorna à etapa \(-1\). Ajuda reduz uma etapa até \(-1\), sem avanço. O atraso de um item na fila não deve aumentar o intervalo: registra-se a tentativa real e calcula-se a próxima data a partir dela, mantendo a data de vencimento anterior no evento.

Critério de “domínio provisório” sugerido para uma primeira versão: ao menos três acertos independentes em três problemas distintos, em duas ou mais sessões; uma tentativa deve ocorrer depois de pelo menos sete dias e uma deve ser variante ou contexto novo. É uma regra de produto para piloto, não um ponto de corte validado pela literatura. O status deve dizer **provisório**; uma tentativa futura malsucedida reabre a competência.

#### Exemplo

Para a competência “resolver equações quadráticas por fatoração”, uma tentativa independente em um problema novo inicia etapa 0 e marca recuperação em três dias. Uma tentativa com dica nessa data agenda dois dias e não aumenta a etapa. Um acerto independente em outro exercício passa a próxima revisão para sete dias. A agenda mede a mesma competência com problemas distintos; refazer uma questão conhecida continua útil, mas não conta sozinho para domínio.

### D.5 Ordenação e orçamento diário

O orçamento deve ser global, não uma soma de limites independentes por lista.

1. A pessoa informa minutos de revisão disponíveis por dia/semana; a tela também deixa reservar uma parte do estudo para conteúdo novo. Enquanto não houver histórico de duração, permitir orçamento por número de itens.
2. Estimar o custo com a mediana de tentativas válidas daquela pessoa e unidade, sem incluir tempo parado. Sem amostra, usar estimativa inicial visível e ajustável.
3. Ordenar primeiro tentativas de competências com falha recente; depois vencimentos mais antigos dentro de uma idade máxima de prioridade; em seguida importância declarada e rotação equilibrada de matéria. Não usar números de prioridade com falsa precisão.
4. Escolher itens até caberem no orçamento. Mostrar “selecionados”, “adiados” e “tempo esperado”. Não apagar o vencimento de itens adiados.
5. Se o orçamento atingir o limite por vários dias, diminuir gradualmente a entrada de competências novas e pedir uma decisão quando o atraso continuar. Não liberar novas matérias ilimitadamente e, simultaneamente, exigir todas as revisões antigas.
6. Dias perdidos não multiplicam o limite no dia seguinte. Vencimentos continuam identificados como atrasados, mas a sessão de hoje nunca excede o limite escolhido sem ação explícita da pessoa.

### D.6 Algoritmo de referência para a primeira implementação

O algoritmo pode ficar em função pura no novo módulo de domínio. As datas de dia devem usar calendários locais ou uma representação YYYY-MM-DD consistente, e o relógio deve ser injetável nos testes.

    registrarTentativa(skill, evento):
        anexar evento validado ao histórico da unidade
        etapa = skill.etapa

        se evento.outcome == fail:
            etapa = -1
            intervalo = 1
        senão se evento.outcome == assisted:
            etapa = máximo(-1, etapa - 1)
            intervalo = 2
        senão:
            etapa = mínimo(etapa + 1, 6)
            intervalo = [3, 7, 14, 30, 60, 90, 180][etapa]

        skill.etapa = etapa
        skill.ultimaTentativa = evento.attemptedAt
        skill.proximaRevisao = somarDiasCalendario(evento.attemptedAt, intervalo)
        skill.dominioProvisorio = avaliarEvidenciasDeVariantes(skill.historico)
        salvarEventoESkillsAtomically()

    montarFilaHoje(skills, budgetMinutes, now):
        vencidos = skills onde proximaRevisao <= hoje e estado != pausado
        ordenar por (falhaRecente desc, diasAtraso desc com teto,
                     importancia desc, ultimaTentativa asc, rotacaoDeMateria)
        para cada competência:
            escolher exercício candidato não usado recentemente
            estimar custo; incluir se couber no orçamento restante
        retornar selecionados, adiados, duraçãoEstimada

Validação de dados: ignorar ou colocar em quarentena timestamps inválidos; impedir resultado desconhecido; deduplicar IDs de evento; não aceitar intervalo negativo; não “graduar” quando falte um campo obrigatório. Se não existe variante disponível, a tela pode usar a mesma questão, mostrar que é repetição do mesmo item e não contar essa tentativa como evidência de transferência.

### D.7 Comparação antes de adotar

Primeiro registrar as novas evidências com a versão de agenda claramente identificada. Comparar o modelo atual de SM-2 por item com a política por competência em unidades equivalentes, não em totais de clique. Medidas mínimas: acerto independente após 7 e 30 dias, acerto em variante diferente, minutos de revisão por competência retida e proporção de sessões que atingem o limite. Em um único usuário, o resultado é exploratório e sujeito a seleção e dificuldade do problema; não deve ser anunciado como demonstração causal ou validação geral.

## E. Mudanças técnicas recomendadas

### Arquitetura atual relevante

- [js/store.js](js/store.js): estado sincronizável, schema implícito em SYNCED, IndexedDB v2 e coleções.
- [js/logic.js](js/logic.js): distribuição do ciclo, SM-2, seleção de exercícios, datas e fila diária.
- [js/screens.js](js/screens.js): montagem das quatro telas.
- [js/modals.js](js/modals.js): formulários, revisão de lista/questão, PDF, OCR e simulados.
- [js/ui.js](js/ui.js): componentes, formulários, renderização, modais e acessibilidade.
- [js/sync.js](js/sync.js): RPC Supabase, cópia completa e armazenamento dos PDFs.
- [sw.js](sw.js): cache de arquivos da aplicação.

### Estado e migração

Adicionar versão de schema do estado e migradores idempotentes no carregamento local e no carregamento remoto. Não é necessário aumentar a versão do IndexedDB apenas para adicionar uma chave ao objeto JSON; aumentar a versão do banco só quando se adicionar ou alterar object store.

- Preservar cópia dos dados originais antes da conversão; exportação JSON restaurável deve existir antes da migração de revisão.
- Converter cada questão individual sem competência explícita em competência provisória exclusiva daquele item. Converter cada chave de lista na mesma condição. **Não inferir** que duas questões da mesma matéria medem a mesma habilidade.
- Manter sem perda listas, gabaritos, imagem, PDF, estado de pausa, datas, histórico SM-2, questão aposentada, ordenação e dados legados. Migração repetida deve produzir o mesmo estado.
- Para os históricos antigos sem tentativa explícita, conservar o dado original e marcar origem como “histórico legado”; não inventar uso de dica, tempo, variante ou acerto autônomo.
- Atualizar o manifesto de dados sincronizáveis em um único lugar; o README promete que chaves novas entram em SYNCED. Versionar o formato RPC e tratar cliente antigo de forma segura.

### Novo módulo de domínio

Criar, por exemplo, [js/learning-model.js](js/learning-model.js) com funções puras para validar tentativas, atualizar etapas, calcular datas, verificar domínio provisório e gerar fila com orçamento. Incluir o script depois do store e antes das telas/modais em [index.html](index.html), e adicioná-lo à lista de arquivos de aplicação do [sw.js](sw.js). Não misturar seleção de agendamento com HTML.

Interfaces locais sugeridas:

- `normalizeLearningData(state, schemaVersion)`
- `recordAttempt(state, attempt, now)`
- `getDueSkills(state, now)`
- `buildReviewSession(state, budget, now)`
- `getMasteryEvidence(state, skillId)`
- `exportBackup(state)` e `restoreBackup(data)`

Persistir evento e projeção no mesmo salvamento lógico. Se o IndexedDB falhar, a interface deve mostrar que a tentativa não foi registrada e oferecer repetir o salvamento; não mostrar sucesso antes da transação concluir.

### Sincronização e privacidade

A estratégia atual “último timestamp vence” precisa de uma versão no servidor que consiga recusar escrita baseada em revisão desatualizada. Antes de editar o cliente, localizar e revisar o SQL/funções de produção de `app_state`; esses arquivos não estão no checkout. Implementar concorrência otimista com revision ID criado no servidor, cópia recuperável e opção de mesclar conflitos. A hora do dispositivo não deve decidir sozinha qual cópia é a correta.

Não tornar a sincronização requisito para estudar. Manter dados locais; explicar o que é enviado na nuvem, qual senha fica neste dispositivo e como exportar/apagar. Considerar separar arquivos de imagem/PDF do JSON completo se o volume de tentativas tornar a sincronização lenta. Medir tamanho e latência antes de mudar transporte. Rever limpeza de arquivos PDF órfãos; hoje a remoção best effort pode deixar arquivo privado sem referência.

### Interface

- Tela Hoje informa tempo estimado, limite, itens adiados e espaço para conteúdo novo.
- Modal de revisão pede resultado depois da resolução, separa ajuda de acerto independente e permite continuar sem timer.
- Atributos HTML nativos para data, número e campos; erro associado com `aria-describedby`; estado e toast anunciados para leitor de tela.
- Em imagem de questão, fornecer campo de descrição/transcrição. Não aceitar imagem sem aviso quando não houver alternativa textual.
- Ao revisar competências misturadas, mostrar o nome de cada competência de forma discreta e a instrução “escolha o procedimento” sem revelar a resposta.
- Preservar tema, uso offline e layout móvel existente.

### Compatibilidade e desempenho

O formato sincronizado contém arrays e imagens comprimidas em base64. Histórico append-only pode aumentar payload e conflito entre aparelhos. Começar medindo quantidade de eventos e tamanho do estado; não implementar algoritmo caro ou chamada de rede para cada sessão. Agrupar gravações, usar transação local, limitar repaint e manter PDFs fora do JSON. Atualizar lista de cache e testar atualização de service worker com uma cópia anterior do app disponível offline.

## F. Backlog priorizado

P0 deve ocorrer antes de uma migração ampla de dados. Os critérios abaixo são critérios de aceite para implementação futura; esta auditoria não os executou.

| ID / prioridade | Objetivo e problema | Resultado esperado | Arquivos / dependências | Risco e critério de aceite |
|---|---|---|---|---|
| SC-01 — **P0: integridade e restauração** | Resolver perda por substituição de estado completo e preparar recuperação. | Exportar/importar backup validado; detectar revisão remota concorrente e pedir resolução, com versão recuperável. | js/store.js, js/sync.js, UI de sync; depende das RPCs e SQL de app_state, ausentes no repo. | Não publicar mudança somente no cliente. Aceite: duas edições concorrentes nunca descartam uma sem aviso e cópia recuperável; JSON inválido não substitui estado local. |
| SC-02 — **P0: orçamento da revisão** | Aplicar teto no primeiro acesso e no total de todas as listas/questões. | Hoje estima carga, respeita teto global e reserva explícita de avanço; indica atrasos sem multiplicar obrigação. | js/logic.js, js/screens.js, js/modals.js, js/store.js. | Risco de postergar item prioritário; mostrar adiados e manter critérios transparentes. Aceite: primeira sessão grande é limitada; fila não promete que um pacote equivale a um exercício. |
| SC-03 — **P1: corrigir alocação e rótulo do ciclo** | Não exceder horas declaradas silenciosamente; diferenciar ciclo manual de semana. | Total alocado cabe nas horas ou excedente é aceito explicitamente; histórico por período. | js/logic.js, js/modals.js, js/screens.js, js/store.js. | Mudança pode alterar distribuição para quem depende do mínimo intencional. Migração/UX precisam mostrar impacto antes de aplicar. |
| SC-04 — **P1: tentativas com evidência** | Registrar resultado, ajuda, problema e data sem coletar dados inúteis. | Eventos versionados e opção de competência individual quando não houver classificação. | js/store.js, novo js/learning-model.js, js/modals.js, index.html, sw.js. | Histórico cresce; medir payload. Aceite: migração não fabrica eventos e é idempotente; resultado falho/ajudado não soma como autônomo. |
| SC-05 — **P1: agenda por competência e variantes** | Resolver limite de repetição do mesmo item e graduação após quatro marcas. | Questões factuais continuam por item; problemas podem mapear a competências e alternar variantes; domínio é provisório e reabrível. | novo js/learning-model.js, js/logic.js, js/screens.js, js/modals.js, esquema do estado. | Erro de classificação mistura conteúdos. Vínculos opcionais, revogáveis e editáveis; nunca inferir só pela matéria. |
| SC-06 — **P1: corrigir datas de calendário** | Evitar UTC no formulário de simulados e revisar datas de revisão em mudança de fuso/DST. | Data inicial local; comparação de dia de calendário consistente. | js/modals.js, js/logic.js. | Não deslocar registros históricos. Aceite com relógio controlado em fuso atrás/à frente de UTC e em virada de dia. |
| SC-07 — **P1: comparar simulados corretamente** | Evitar diferença bruta entre provas sem equivalência. | Identificar exame/fase/ano e comparar grupos equivalentes; total mostra escopo. | js/store.js, js/modals.js, js/screens.js. | Exames antigos incompletos precisam permanecer legíveis como “comparabilidade desconhecida”. |
| SC-08 — **P1: acessibilidade das avaliações** | Garantir que gabarito, imagem, erro e feedback sejam utilizáveis por leitor de tela. | Enunciado transcritível, foco/modal correto, erros anunciados e resultado indicado por texto além da cor. | js/ui.js, js/screens.js, js/modals.js, css/styles.css. | Não piorar fluxo móvel/teclado. Aceite: tentativa completa sem mouse e leitura de erros/status com leitor de tela. |
| SC-09 — **P2: métricas separadas** | Não usar horas, cliques ou itens como substitutos de aprendizagem. | Painel de avanço, retenção tardia, variantes e carga, com definições visíveis. | js/store.js, js/screens.js, módulos de revisão e simulados. | Amostra pequena pode induzir conclusões; mostrar tamanho da amostra e nunca rotular uma correlação como efeito causal. |
| SC-10 — **P2: registro de sessão de estudo** | Conectar Study Log com avanço observado sem exigir cronômetro. | Uma sessão opcional registra início/fim, unidade e progresso; horas planejadas e realizadas ficam distintas. | js/store.js, js/modals.js, js/screens.js. | Timer pode causar pressão e dados faltantes; progresso manual continua disponível. |
| SC-11 — **P2: simulado em sessão** | Permitir uma prova real cronometrada e revisão de erros por competência. | Iniciar/pausar/finalizar, preservar tentativa interrompida, associar erros a tópicos após a prova. | js/store.js, js/modals.js, js/screens.js, css/styles.css. | Mais escopo; implementar após comparabilidade, migração e backup. |
| SC-12 — **P3: calibrar algoritmo** | Avaliar a política-piloto frente ao baseline, antes de aumentar complexidade. | Relatório de retenção por versão, problema novo/variante, atrasos e minutos; decisão de manter/reverter. | js/learning-model.js e dados de tentativas; precisa de volume suficiente e consentimento para qualquer agregação externa. | Dados de um só usuário não generalizam. Não treinar modelo nem chamar FSRS sem amostras e avaliação específica para o tipo de questão. |

## G. Guia de execução para um agente de implementação

### Contexto e estado final

Você está trabalhando em uma PWA pequena com JavaScript sem build. O escopo futuro é proteger dados e melhorar a qualidade das revisões sem remover fluxo existente. O estado final é: ciclos que respeitam o orçamento declarado; uma fila limitada e inteligível; tentativas que distinguem falha, ajuda e acerto independente; competências opcionais ligadas a problemas variados; progresso local/offline e sincronização recuperável; métricas que separam atividade de retenção.

Use o README e o changelog como contrato. Examine primeiro [js/store.js](js/store.js), [js/logic.js](js/logic.js), [js/screens.js](js/screens.js), [js/modals.js](js/modals.js), [js/ui.js](js/ui.js), [js/sync.js](js/sync.js), [index.html](index.html) e [sw.js](sw.js). Faça cada fase em mudança pequena e inspecionável.

### Ordem de trabalho obrigatória

1. **Mapear e assegurar dados.** Criar exportação e restauração testadas. Solicitar/obter a implementação do servidor RPC e rever como estado é escrito antes de editar a estratégia de sync. Registrar conflito sem substituir dados. Não tocar no segredo do usuário em logs.
2. **Limitar a carga.** Tornar o limite global e aplicar desde a primeira revisão. Recalcular contadores como itens/unidades e minutos, nunca por quantidade de pacotes/listas. Acrescentar tratamento para revisão atrasada sem “dobrar” a meta.
3. **Versionar estado e migrar.** Introduzir schemaVersion; migrar local e remoto; preservar estado e cópia antes de converter. Migrar a partir de fixture real antiga; segunda execução não pode duplicar eventos nem alterar resultado.
4. **Introduzir a tentativa.** Acrescentar resultado `fail/assisted/independent`, ajuda, variante e tempo opcional. Atualizar e salvar com transação; cancelamento da modal não pode marcar exercício como resolvido.
5. **Habilitar competência.** Permitir agrupar problemas relacionados explicitamente. Item sem vínculo vira competência individual provisória. Não agrupar todos os itens de uma matéria e não apagar chaves de lista.
6. **Ligar política-piloto.** Implementar a tabela de intervalos em função pura, com relógio injetado, etapa e versão. Manter SM-2 para itens legados até decisão explícita de migração; comparar por versão de agendador.
7. **Ajustar interface e acesso.** Exibir orçamento e adiados, estado de domínio provisório e feedback textual. Fazer a jornada funcionar com teclado, leitor de tela e largura móvel.
8. **Mensurar.** Só após gerar eventos suficientes mostrar retenção e transferência. Marcar amostra baixa e não inferir causa de associação.

### Regras de negócio para não violar

- Nunca substituir estado local válido por resposta remota inválida, antiga ou sem revisão conhecida.
- Nunca considerar leitura da resolução ou acerto com dica como recuperação independente.
- Nunca tratar questão repetida como tentativa de transferência para habilidade.
- Não inferir habilidade pela matéria. Exigir vínculo explícito ou criar unidade isolada.
- Não remover exame, lista, questão, PDF, histórico, gabarito ou registro antigo numa migração.
- Não contar uma lista inteira como uma revisão só para cumprir limite.
- Não transformar tempo de tela em tempo ativo sem uma sessão iniciada e opção de pausar.
- Manter operação offline para adicionar/estudar registros locais; falha de sync deve ser recuperável.
- Usar texto e estado além de cor; respeitar movimento reduzido, foco visível e esquema escuro/claro.
- Manter uma alteração em `APP_FILES` no service worker para cada script novo; manter ordem de carregamento documentada.
- O repositório não contém RPC SQL de estado; não simular segurança ou concorrência no front-end. Não copiar qualquer credencial do ambiente para o código ou relatório.

### Verificações de aceite da futura implementação

- Alocação de qualquer conjunto de pesos e matérias respeita o total informado ou apresenta um pedido explícito para excedê-lo.
- Primeiro acesso a uma lista com dezenas de itens respeita limite e mostra o restante.
- Soma de várias listas vencidas respeita orçamento diário global; adiamentos e atraso continuam visíveis, sem backlog obrigatório crescente.
- Para cada resultado, a próxima data e etapa correspondem à regra-piloto; atraso, relógio inválido, mudança de fuso, dia bissexto e virada de dia não corrompem data.
- Repetição da mesma questão não conta como variante; gabarito/resolução consultados antes da resposta não contam como independente.
- Uma falha em competência provisoriamente dominada reabre a agenda e preserva histórico.
- Migração local/remota é idempotente, mantém arquivos PDF e dados antigos, e pode ser restaurada do backup.
- Simulações de sincronização concorrente não perdem silenciosamente uma edição; servidor rejeita revisão obsoleta ou abre conflito.
- Campos obrigatórios têm rótulo e erro anunciável; modal abre, prende e devolve foco corretamente; enunciado por imagem tem alternativa textual.
- Atualização do service worker funciona online e a versão anterior em cache continua abrindo offline.

### Limitações de execução neste repositório

Não há harness de testes, pacote de scripts ou configuração de build. A próxima implementação deve criar verificações puras para alocação, datas, fila, cálculo de intervalo e migração antes de ligar a interface. Revisão do SQL RPC e ensaio entre dois aparelhos dependem de arquivos/configuração que não foram incluídos neste checkout.

## H. Métricas: atividade e aprendizagem

Não mostrar um único “score de aprendizado” a partir de horas e cliques. Separar medidas de uso, continuidade, aprendizagem e carga.

| Dimensão | Métrica | Definição sugerida | O que não permite concluir |
|---|---|---|---|
| Atividade | Horas planejadas e registradas | Horas semanais declaradas vs. registros manuais; rotular claramente que o tempo não é medido automaticamente. | Não prova concentração, qualidade nem aprendizagem. |
| Atividade | Avanço de conteúdo | Unidades ou posições diferentes concluídas por matéria e semana; impedir que salvar a mesma posição conte como novo avanço. | Não demonstra retenção ou domínio. |
| Adesão | Sessões iniciadas/concluídas | Revisões iniciadas e encerradas; permitir interrupção sem punição. | Concluir fila pode ser efeito de fila curta, não de maior conhecimento. |
| Carga | Minutos estimados/observados | Estimativa antes da sessão, duração ativa opcional e proporção que atingiu o teto. | Timer bruto inclui pausas e pode ser incompleto. |
| Carga | Atraso sustentável | Quantidade de itens vencidos, atraso mediano, fração transferida por limite e tempo até recuperar a rotina. | Atraso não é nota nem falha moral do usuário. |
| Aprendizagem | Recuperação tardia independente | Acertos sem ajuda entre itens tentados após 7 ou 30 dias, com denominador e tamanho de amostra. | Não indica transferência se a questão for idêntica. |
| Aprendizagem | Generalização para variante | Acerto independente em problema variante/novo da mesma competência após intervalo. | Um único item novo pode ser mais fácil/difícil por outros motivos. |
| Aprendizagem | Taxa de lapsos | Falhas ou respostas assistidas divididas pelas tentativas vencidas, segmentadas por atraso, competência e versão do agendador. | Não compara competências sem considerar dificuldade e seleção de questões. |
| Aprendizagem | Calibração de confiança | Diferença entre confiança opcional e resultado real, por competência e amostra. | Não deve ser exibida como julgamento pessoal; dados faltantes são esperados. |
| Avaliação | Simulado comparável | Mudança por matéria apenas entre provas identificadas como mesma fase/escopo; total combinado com composição visível. | Não atribuir mudança ao app sem controle de dificuldade, estudo externo e número de provas. |
| Eficiência | Minutos por competência retida | Tempo registrado dividido por competências que mantêm acerto tardio independente e em variante. | Não comparar pessoas sem normalizar ponto de partida e dificuldade. |

Relatar sempre quantidade de tentativas, intervalo até o teste, proporção de resposta assistida e origem da questão. Uma taxa de 90% em cinco tentativas não deve aparecer como equivalente a 90% em quinhentas. Começar com tendências individuais; não publicar dado pessoal nem agregar na nuvem sem finalidade clara e consentimento.

## Referências

1. Ruitenburg, S. K. et al. (2026). “A Meta-Analysis of the Effectiveness and Boundary Conditions of Retrieval Practice, Distributed Practice, and Interleaved Practice in Authentic School Classrooms.” *Educational Psychology Review*, 38, art. 137. Meta-análise em salas de aula; não determina agenda individual para adultos. [Artigo e resumo](https://link.springer.com/article/10.1007/s10648-026-10225-5).
2. Murray, E., Horner, A. J., & Göbel, S. M. (2025). “A Meta-analytic Review of the Effectiveness of Spacing and Retrieval Practice for Mathematics Learning.” *Educational Psychology Review*, 37, art. 75. [Artigo e resumo](https://link.springer.com/article/10.1007/s10648-025-10035-1).
3. Ebersbach, M. & Barzagar Nazari, K. (2020). “No Robust Effect of Distributed Practice on the Short- and Long-Term Retention of Mathematical Procedures.” *Frontiers in Psychology*, 11, 811. Estudo de procedimentos de permutação; resultado nulo nas condições examinadas. [Artigo](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2020.00811/full).
4. Brunmair, M. & Richter, T. (2019). “Similarity Matters: A Meta-analysis of Interleaved Learning and Its Moderators.” *Psychological Bulletin*, 145(11), 1029–1052. [DOI](https://doi.org/10.1037/bul0000209).
5. Rohrer, D., Dedrick, R. F., Hartwig, M. K., & Cheung, C.-N. (2020). “A randomized controlled trial of interleaved mathematics practice.” *Journal of Educational Psychology*, 112(1). O exemplo escolar não deve ser confundido com simples alternância de matérias. [DOI](https://doi.org/10.1037/edu0000367).
6. Cepeda, N. J. et al. (2008). “Spacing Effects in Learning: A Temporal Ridgeline of Optimal Retention.” *Psychological Science*, 19(11), 1095–1102. O intervalo depende do horizonte de retenção. [DOI](https://doi.org/10.1111/j.1467-9280.2008.02209.x).
7. Pan, S. C. & Rickard, T. C. (2018). “Transfer of test-enhanced learning: Meta-analytic review and synthesis.” *Psychological Bulletin*, 144(7), 710–756. [PubMed](https://pubmed.ncbi.nlm.nih.gov/29733621/).
8. Dunlosky, J. et al. (2013). “Improving Students’ Learning With Effective Learning Techniques.” *Psychological Science in the Public Interest*, 14(1), 4–58. [APS](https://www.psychologicalscience.org/publications/journals/pspi/learning-techniques.html).
9. Anki Manual. “Deck Options — FSRS.” Documentação operacional para agendamento de cartões de memória, não estudo de eficácia para problemas matemáticos. [Manual](https://docs.ankiweb.net/deck-options.html).

---

## Status de execução — 14 de dezembro de 2026

O plano foi implementado no cliente até onde o conteúdo deste checkout permite, junto com a nova tela de metas. “Feito” abaixo significa que há código e interface correspondentes; não significa que a experiência foi validada em navegador, com leitor de tela, em outro fuso ou entre dois aparelhos. A abertura de gabarito/resolução é registrada separadamente: o app nunca deduz ajuda a partir dela; o resultado assistido depende da marcação do usuário.

| Item | Estado | Implementado | Falta fazer |
|---|---|---|---|
| **SC-01 Integridade e restauração** | **Parcial** | Backup JSON exportável/restaurável, validação antes de aplicar, cópia local antes de migração/restauração, interface para listar e recuperar cópias locais e rejeição de payload remoto inválido. Se salvar uma restauração falhar, o estado anterior é refeito na memória. | Proteção contra escrita concorrente depende das RPCs e do schema `app_state`, ausentes neste repositório. PDFs legados mantidos no object store separado não entram nessas cópias JSON; o histórico de backups ainda não tem política de retenção. Auditar SQL e ensaiar conflito entre dois aparelhos quando esses recursos estiverem disponíveis. |
| **SC-02 Orçamento da revisão** | **Implementado no cliente** | Teto global em minutos, estimativa por exercício/questão, teto por lista inclusive na primeira revisão, fila por unidade, adiados visíveis, reserva configurável para avanço de conteúdo e opção explícita “Continuar tudo”. Se nenhuma unidade cabe no orçamento, o app oferece ajustar as configurações ou ignorar os limites conscientemente. A agenda dos itens adiados não é avançada artificialmente. | Ainda não há contenção da entrada de novos itens se o atraso crescer de forma persistente. A estimativa usa minutos configurados, não duração observada. |
| **SC-03 Alocação e ciclo** | **Parcial** | A alocação cabe no total declarado; mínimo é aplicado quando todos cabem e há aviso quando não cabem. A interface chama o período de “ciclo atual” e arquiva horas/divisão ao reiniciar. | Períodos de calendário configuráveis e fechamento semanal automático continuam fora da implementação; ciclos seguem manuais. |
| **SC-04 Tentativas com evidência** | **Parcial** | Eventos append-only guardam resultado, competência explícita ou unidade individual, referência do exercício, representação, abertura do gabarito/resolução, confiança opcional, tempo ativo informado em questão/item da fila e versão do agendador. Migrações aditivas não fabricam tentativas antigas. Ajuda só é marcada pela escolha do usuário. | Tempo é opcional e manual; sessão de vários exercícios não registra duração por item. Falta conferir migração contra fixtures reais antigos, verificar idempotência e medir crescimento do payload. Só houve checagem de sintaxe; não foram executados testes comportamentais automatizados. |
| **SC-05 Agenda por competência** | **Parcial** | Competências são vinculadas manualmente e editáveis; itens de uma competência alternam quando possível; a política piloto tem versão, falha reabre a agenda e domínio provisório exige três problemas, três dias distintos ao longo de pelo menos sete dias e uma variante/contexto novo. Questões sem vínculo mantêm SM-2. | Mistura de estratégias entre competências relacionadas não foi implementada. Os limiares e intervalos são hipóteses configuradas, ainda sem comparação com baseline. Rever vínculos incorretos depende da edição feita pela pessoa. |
| **SC-06 Datas de calendário** | **Implementado no código; validação pendente** | Campo de data usa calendário local e agendamentos usam adição de dias locais, evitando conversão UTC acidental na entrada. | Verificar em fusos distintos, virada de dia, horário de verão e casos de dia bissexto com relógio controlado. A interface não foi exercitada. |
| **SC-07 Comparabilidade de simulados** | **Parcial** | Registro aceita data local, tipo/prova, fase, ano, escopo por matéria e tempo. Comparação bruta só aparece entre registros com mesmo tipo, fase, ano e conjunto de matérias; históricos sem dados mostram comparabilidade desconhecida. | Não há ajuste por dificuldade, composição interna ou equivalência oficial das provas; duas provas identificadas ainda podem não ser comparáveis. |
| **SC-08 Acessibilidade** | **Parcial** | Erros têm `role=alert`, toast anuncia status, conteúdo atrás do modal fica inerte, foco é preso/restaurado e imagens de questão/resolução aceitam descrição alternativa ou transcrição. | Não foi feita jornada real com teclado, leitor de tela ou celular. Erros não estão associados de forma sistemática ao campo específico; rever contraste, nomes acessíveis e estados de seleção além de cor. |
| **SC-09 Métricas** | **Parcial** | Atividade e resultados aparecem separados. Revisão mostra amostra e coortes do agendador, proporção independente com denominador após ≥7 e ≥30 dias em outro problema, confiança e minutos informados. | Não há cálculo formal de calibração da confiança, nem atraso/carga completa por coorte. Tempos são autorrelatados, amostras podem ser pequenas e as contagens não provam retenção geral, transferência ou efeito do app. |
| **SC-10 Sessão de estudo** | **Parcial** | Study Log registra unidade, posição, início/fim e duração manual opcional; mostra as dez sessões recentes e o avanço fica acessível pelo fluxo “Próxima matéria”. Repetir a mesma posição não conta como avanço novo. | Não há cronômetro nem edição/remoção de sessão registrada; o fluxo continua manual. |
| **SC-11 Simulado cronometrado** | **Parcial** | Sessão pode iniciar, pausar, retomar, finalizar e sobreviver a interrupção/reabertura no mesmo aparelho. O resultado registra duração cronometrada e aceita tópicos para revisar por matéria; sessões ativas não são sincronizadas. | Tópicos são anotações livres no resultado, sem associação a competências ou reativação automática da agenda. A precisão do relógio e a recuperação após suspensão do navegador precisam de validação em aparelhos/navegadores reais. |
| **SC-12 Calibração do algoritmo** | **Pendente de dados** | A tela já separa eventos por versão do agendador e mostra algumas tentativas tardias e variadas sem alegação causal. | Falta volume suficiente, relatório comparativo contra SM-2 por atraso/variante/minutos e uma decisão documentada para manter ou reverter o piloto. Não exportar/agregar dados pessoais sem finalidade e consentimento. |
| **SC-13 Metas e objetivos** | **Implementado no cliente; validação pendente** | Nova tela sincronizada com criação/edição, matéria e prazo opcionais, progresso numérico/unidade opcionais, pausa, retomada, conclusão, reabertura e exclusão. Aviso curto da Lei de Parkinson orienta prazos realistas. Migração de dados antigos cria coleção vazia. | Fazer a jornada real em desktop/celular e com leitor de tela; metas não se atualizam automaticamente com Study Log ou simulados, o progresso numérico é informado manualmente. |

### Próxima sequência recomendada

1. Fazer revisão estática final e criar testes puros para alocação, migração, calendário, agenda e orçamento; executar em relógios/fusos controlados.
2. Quando o SQL/RPC de estado estiver disponível, implementar revisão concorrente no servidor e simular conflito entre dois aparelhos.
3. Validar fluxos de revisão, simulados e acessibilidade em navegador, celular e com leitor de tela.
4. Ajustar comparabilidade de simulados e política de backlog a partir de critérios de produto, sem inferir aprendizagem de simples atividade.
5. Só calibrar a agenda depois de observar amostras suficientes, mantendo a versão piloto identificada e reversível.

**Encerramento:** implementação do cliente registrada nos arquivos e no changelog. Os pontos marcados como parciais ou pendentes acima são o trabalho restante; nenhuma validação de usabilidade ou concorrência em servidor foi realizada nesta etapa.
