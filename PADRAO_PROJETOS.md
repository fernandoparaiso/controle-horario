# 📐 Padrão de Arquitetura, Design e UX/UI para Projetos Web

Este documento define as diretrizes padrão de **Design, Navegação, Validação Visual e Arquitetura de Software** estabelecidas no desenvolvimento das aplicações web (como o **Controle de Horário**). 

Estes padrões devem ser seguidos como referência obrigatória na criação de novos projetos e evoluções de sistemas.

---

## 🎨 1. Sistema de Design e Estética Visual

### 1.1 Paleta de Cores & Variáveis CSS
Todas as páginas devem utilizar variáveis CSS (`:root`) com suporte nativo a **Dark Mode (Glassmorphism)** e **Light Mode**.

```css
:root {
  /* Fundo e Superfícies Glassmorphism */
  --bg-main: #0f172a;
  --bg-card: #1e293b;
  --bg-card-hover: #334155;
  --bg-header: #0f172a;
  --border-color: rgba(255, 255, 255, 0.12);
  --text-main: #f8fafc;
  --text-muted: #94a3b8;
  
  /* Cores de Destaque (Accents) */
  --accent-blue: #3b82f6;
  --accent-indigo: #6366f1;
  --accent-cyan: #06b6d4;
  --accent-green: #10b981;
  --accent-amber: #f59e0b;
  --accent-red: #ef4444;
  --accent-purple: #8b5cf6;
  --accent-pink: #ec4899;

  /* Bordas e Sombras */
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --shadow-main: 0 10px 30px -10px rgba(0, 0, 0, 0.5);
}
```

> Nota: esta é a paleta efetivamente usada nas aplicações atuais (baseada em Tailwind Slate).
> Se o objetivo for adotar a paleta "Glassmorphism" mais escura descrita em versões anteriores
> deste documento (`--bg-main: #090d16`), ajuste o `index.html` do projeto de referência para
> que ambos fiquem sincronizados — hoje o código e este documento devem apontar para os mesmos valores.

### 1.2 Tipografia Modernizada
- **Títulos e Destaques**: Fonte `Outfit` (Google Fonts), com pesos 700 a 900.
- **Corpo e Tabelas**: Fonte `Inter` (Google Fonts), pesos 400 a 700.

---

## ↔️ 2. Padrão de Navegação: Rolagem Inteligente por Bordas (Edge Auto-Scroll)

### 2.1 Conceito do Padrão
Para evitar a necessidade de o usuário arrastar a barra de rolagem horizontal inferior em tabelas grandes ou visualizações largas, utiliza-se a **Rolagem Inteligente por Extremidades (Edge Auto-Scroll)** com **Zona Morta Central (Center Dead Zone)**.

### 2.2 Regras de Funcionamento
1. **Margem Externa (18% nas extremidades esquerda/direita)**:
   - Ao mover o cursor para a margem direita (`mouseX > 82%`), a tela desliza suavemente para a direita.
   - Ao mover o cursor para a margem esquerda (`mouseX < 18%`), a tela desliza suavemente para a esquerda.
   - A velocidade de rolagem cresce exponencialmente quanto mais próximo da borda o mouse estiver (`Math.pow(intensity, 1.5)`).
2. **Zona Central de Leitura (64% centrais)**:
   - No centro da tabela, a posição horizontal fica **100% FIXA e TRAVADA**.
   - Movimentar o mouse para cima ou para baixo para ler registros/linhas **nunca altera o scroll horizontal**, garantindo estabilidade total.

### 2.3 Código de Referência do Padrão (JavaScript)
```javascript
let edgeScrollSpeed = 0;
let edgeScrollAnimFrame = null;

function initTableAutoScroll() {
  const container = document.getElementById('viewTable');
  if (!container || container.dataset.scrollInitialized) return;
  container.dataset.scrollInitialized = 'true';

  container.addEventListener('mousemove', (e) => {
    const rect = container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const width = rect.width;
    const maxScroll = container.scrollWidth - container.clientWidth;

    if (maxScroll <= 0) {
      edgeScrollSpeed = 0;
      return;
    }

    const edgeThreshold = 0.18; // 18% de margem ativa
    const leftBoundary = width * edgeThreshold;
    const rightBoundary = width * (1 - edgeThreshold);

    if (mouseX < leftBoundary) {
      const intensity = (leftBoundary - mouseX) / leftBoundary;
      edgeScrollSpeed = -Math.pow(intensity, 1.5) * 22;
    } else if (mouseX > rightBoundary) {
      const intensity = (mouseX - rightBoundary) / (width - rightBoundary);
      edgeScrollSpeed = Math.pow(intensity, 1.5) * 22;
    } else {
      edgeScrollSpeed = 0; // Zona central: TOTALMENTE FIXO
    }

    if (edgeScrollSpeed !== 0 && !edgeScrollAnimFrame) {
      edgeScrollAnimFrame = requestAnimationFrame(stepEdgeScroll);
    }
  });

  container.addEventListener('mouseleave', () => {
    edgeScrollSpeed = 0;
    if (edgeScrollAnimFrame) {
      cancelAnimationFrame(edgeScrollAnimFrame);
      edgeScrollAnimFrame = null;
    }
  });
}

function stepEdgeScroll() {
  const container = document.getElementById('viewTable');
  if (!container || edgeScrollSpeed === 0) {
    edgeScrollAnimFrame = null;
    return;
  }
  container.scrollLeft += edgeScrollSpeed;
  edgeScrollAnimFrame = requestAnimationFrame(stepEdgeScroll);
}
```

---

## 🔴 3. Padrão de Validação e Destaque Visual de Ocorrências (Regras em Vermelho)

### 3.1 Identificação de Anomalias e Pontualidade
Qualquer discrepância em relação ao horário ou meta esperada deve ser **destacada de forma imediata em vermelho vibrante**.

### 3.2 Casos de Destaque Vermelho:
- **Atraso na Entrada (`in1 > expectedIn`)**: Destaca o campo de horário da Entrada 1.
- **Atraso no Almoço (`in2 > expectedIn2`)**: Destaca o campo de retorno do almoço.
- **Saída Antecipada de Manhã (`out1 < expectedLunchStart`)**: Destaca a saída de almoço se o usuário saiu antes do horário.
- **Saída Antecipada à Tarde (`out2 < expectedExit`)**: Destaca a saída final se o usuário saiu antes da hora.
- **Jornada Incompleta / Meio Período**: Destaca o saldo do dia e as horas trabalhadas em vermelho.

### 3.3 Estilo CSS do Campo em Vermelho
```css
.input-late {
  background: rgba(239, 68, 68, 0.28) !important;
  border: 1px solid var(--accent-red) !important;
  color: #fca5a5 !important;
  font-weight: 800 !important;
  box-shadow: 0 0 10px rgba(239, 68, 68, 0.45);
  animation: pulseRed 2s infinite ease-in-out;
}

@keyframes pulseRed {
  0%, 100% { box-shadow: 0 0 6px rgba(239, 68, 68, 0.4); }
  50% { box-shadow: 0 0 12px rgba(239, 68, 68, 0.7); }
}
```

---

## 📝 4. Subsistema de Justificativas e Abatimento de Horas

### 4.1 Interface de Justificativa
Sempre que uma ocorrência (falta, atraso, saída antecipada ou jornada parcial) for detectada:
1. Exibir uma etiqueta de alerta na coluna de status (`⚠️ Atrasado`, `⚠️ Saída Antecipada`, `❌ Falta`).
2. Fornecer um botão direto de ação rápida **`✍️ Justificar`**.
3. No modal de edição, disponibilizar uma seção de justificativa contendo:
   - Checkbox para ativar justificativa.
   - Menu suspenso com categorias padronizadas:
     - 🏃 **Saída Antecipada / Meio Período**
     - ⏱️ **Jornada Incompleta / Poucas horas trabalhadas**
     - 🏥 **Saída por Saúde / Consulta Médica**
     - 🏥 **Atestado Médico Integral**
     - 💼 **Serviço Externo / Reunião**
     - 🚗 **Trânsito / Problema no Transporte**
     - 🏠 **Problema Pessoal / Familiar**
     - ⏰ **Esquecimento / Ajuste no Ponto**
     - 📝 **Outro Motivo**
   - Campo de texto livre para detalhes/observações.
   - Checkbox para **Abonar Horas** (zerando o impacto do déficit no saldo geral do banco de horas).

### 4.2 Exibição de Status Justificado
Quando justificado, o registro recebe um selo verde:
`<span class="tag-justified">✅ [Motivo] (Abonado)</span>`

---

## 💾 5. Persistência, Segurança e Exportação

1. **Segurança**: Criptografia de senhas com `SHA-256` via `crypto.subtle.digest`.
2. **Persistência**: Salvamento em `localStorage` estruturado em JSON com versionamento.
3. **Exportação & Backup**:
   - Exportação em **CSV (Excel)** formatado com delimitador `;` e codificação UTF-8.
   - Backup e Restauração em formato **JSON**.
   - Suporte a impressão limpa via `@media print`.

---

## 📋 6. Checklist de Qualidade para Novos Projetos

- [ ] Variáveis CSS `:root` com suporte a Dark Glassmorphism e Light Mode.
- [ ] Tipografia configurada com `Outfit` para títulos e `Inter` para conteúdo.
- [ ] Auto-scroll por margens (18% threshold) ativado em tabelas horizontais.
- [ ] Destacadores de anomalia/erro configurados em vermelho com pulsing.
- [ ] Fluxo intuitivo de justificativa para desvios de regra/meta.
- [ ] Persistência em `localStorage` e opção de exportação em CSV/JSON.
