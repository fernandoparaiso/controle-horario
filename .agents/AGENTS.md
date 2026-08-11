# Diretrizes de Projeto & Agente (Workspace Rules)

Toda assistência e geração de código neste repositório/workspace deve obrigatoriamente seguir as diretrizes documentadas em [PADRAO_PROJETOS.md](file:///c:/Users/usinagem/Desktop/ESTUDOS/PADRAO_PROJETOS.md).

## Padrões Mandatórios de UX/UI & Comportamento:

1. **Visual & Estética (Dark Glassmorphism & Light Mode)**:
   - Utilizar variáveis CSS `:root` para cores e componentes.
   - Fontes: `Outfit` (títulos) e `Inter` (corpo).

2. **Navegação por Cantos / Extremidades (Edge Auto-Scroll)**:
   - Em tabelas horizontais largas, aplicar a rolagem inteligente por margens (18% nas extremidades esquerda e direita).
   - Manter a área central (64% centrais) com posição horizontal **100% FIXA e ESTÁVEL**, evitando deslizes laterais indesejados ao mover o cursor verticalmente para cima/baixo.

3. **Destaque em Vermelho de Anomalias & Incompletude**:
   - Destacar em vermelho vibrante (`.input-late`) qualquer atraso de entrada, atraso de almoço, saída antecipada (ex: sair às 10:00) ou jornada incompleta.

4. **Subsistema de Justificativa**:
   - Disponibilizar botão direto `✍️ Justificar` e modal com motivos padronizados (Saída Antecipada, Jornada Incompleta, Atestado Médico, etc.) e opção de abonar horas.

5. **Persistência & Backup**:
   - Usar `localStorage` em JSON com senha SHA-256 e exportação em CSV (delimitador `;`).

6. **Modais Tecnológicos e UI Futurista**:
   - Para opções e escolha de tema, modais devem utilizar um design tecnológico de altíssimo nível.
   - Usar backgrounds em `radial-gradient` escuro e desfoque agressivo (`backdrop-filter: blur`).
   - Cartões de opções devem conter bordas com gradiente cônico animado (`conic-gradient`), elevação e glow intenso no `hover`.
   - Textos de título devem ter `linear-gradient` clipado com animação de movimento (efeito cyberpunk/boot do sistema).

7. **Padrão de Saída (Logoff/Exit)**:
   - Todo fluxo de saída deve possuir uma confirmação inicial nativa (Ex: `confirm("Deseja mesmo sair do sistema?")`).
   - Se aceita, exibir primeiramente um Modal de Despedida/Agradecimento pelo uso do serviço antes de efetivamente bloquear a tela.
