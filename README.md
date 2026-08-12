# ⏰ Controle de Horário & Banco de Horas

![Status](https://img.shields.io/badge/Status-Ativo-success?style=for-the-badge)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Segurança](https://img.shields.io/badge/Segurança-SHA--256-blueviolet?style=for-the-badge)

Uma aplicação web moderna, responsiva e inteiramente client-side projetada para a gestão inteligente de jornada de trabalho e banco de horas. Combinando uma interface de altíssimo nível estético com lógicas avançadas de produtividade, a aplicação garante que o registro diário seja uma tarefa simples, rápida e segura.

## ✨ Destaques e Funcionalidades

* 🔐 **Segurança e Privacidade Locais**: Toda a aplicação roda localmente e offline. O acesso é protegido por senha (hash SHA-256), e os dados do banco de horas são **cifrados em repouso com AES-GCM** (chave derivada da sua senha via PBKDF2) antes de serem salvos no `localStorage` — ou seja, inspecionar o armazenamento local sem a senha correta não expõe os registros.
* 🤖 **Preenchimento Automático (Auto-fill)**: Para máxima comodidade, horários regulares (como jornadas de segunda a quinta vs. sexta-feira) são pré-preenchidos automaticamente, exigindo a sua interação apenas caso ocorram anomalias.
* 🎨 **Design Futurista e UX Premium**: Apresenta dois temas deslumbrantes (Escuro Moderno / Claro Limpo). Componentes críticos — como cartões de acesso, alertas e modais — utilizam o **( recurso luz )**, um efeito exclusivo de borda com gradiente animado que traz uma identidade tecnológica e imersiva.
* 📊 **Gestão Inteligente de Ocorrências**: O sistema rastreia, aponta em vermelho e compila automaticamente no final da página qualquer anomalia (atrasos, saídas antecipadas, jornadas incompletas). Conta com um fluxo nativo para justificar faltas e abonar horas de forma transparente.
* 🖱️ **Edge Auto-Scroll (Rolagem por Extremidades)**: Tabelas largas utilizam um mecanismo de UX inovador: a tela só rola horizontalmente se você encostar o mouse nas bordas da tabela. O centro da visão permanece 100% fixo, garantindo que você nunca perca a linha que está lendo.
* 💾 **Portabilidade**: Oferece a exportação dos fechamentos mensais em CSV (compatível com Excel) e suporte nativo a Backup/Restore do banco de dados completo via arquivos JSON.

## 🚀 Como Utilizar

Por ser uma aplicação **Single Page Application (SPA)** focada em client-side, o uso não requer instalações de pacotes, builds complexos ou bancos de dados (basta um navegador web).

> **Importante:** o projeto é composto por 3 arquivos (`index.html`, `styles.css` e `app.js`) que precisam permanecer **na mesma pasta**. Copie/baixe os três juntos — abrir só o `index.html` isolado quebra o layout e as funcionalidades.

1. Clone o repositório:
   ```bash
   git clone https://github.com/fernandoparaiso/controle-horario.git
   ```
2. Abra o arquivo principal em seu navegador:
   ```bash
   # No Windows
   start index.html
   ```
3. **Primeiro Acesso (Cadastro Obrigatório):** Ao abrir a aplicação pela primeira vez e selecionar o tema, você será direcionado para uma tela de **Cadastro Inicial**. 
   - *Nota:* A senha padrão antiga do sistema era `1234`, mas por questões de segurança, agora é exigido o cadastro de um E-mail e uma **Senha Forte**.
   - A sua nova senha forte deve obrigatoriamente conter pelo menos **1 letra maiúscula** e **1 caractere especial** (ex: `!@#$&*.,;`).
4. Nos próximos acessos, o sistema solicitará o e-mail cadastrado e a nova senha forte para desbloquear a interface.

### 🔐 Sobre a criptografia dos dados

Além de proteger o acesso à interface, a sua senha é usada para **derivar uma chave real de criptografia (PBKDF2 + AES-GCM)**, que cifra o banco de horas salvo no navegador (`localStorage`). Isso significa que abrir as ferramentas de desenvolvedor ou inspecionar o `localStorage` sem saber a senha correta não revela seus registros — eles aparecem como dados ilegíveis.

**Consequência importante:** se você esquecer a senha e usar a recuperação por link, uma nova senha é definida, mas os **registros salvos com a senha anterior não podem mais ser abertos** (não há como decifrá-los sem a senha antiga). Por isso:
- Exporte backups em JSON periodicamente (`Configurações → Backup JSON`).
- Se precisar recuperar a senha, tenha um backup recente à mão para reimportar os dados depois de entrar com a nova senha.

Isso é uma limitação inerente a qualquer criptografia feita inteiramente no navegador, sem um servidor — é o preço de a proteção ser real, e não apenas visual.

## 🛠️ Tecnologias Envolvidas

* **HTML5 Semântico**: Estruturação acessível.
* **Vanilla CSS (CSS3)**: Sem frameworks. Todo o *Glassmorphism*, paletas dinâmicas, variáveis CSS locais (`:root`) e animações (`conic-gradient`) foram construídos de maneira nativa e otimizada.
* **Vanilla JavaScript (ES6+)**: Lógica de cálculo de banco de horas, manipulação de DOM, APIs do navegador (`localStorage`, `crypto.subtle` para hashing SHA-256 e criptografia AES-GCM/PBKDF2) e geração de CSV/JSON em tempo real.
