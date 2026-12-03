# Freire Advogados & Associados — Pacote Completo de Implantação

Site institucional premium, responsivo e interativo desenvolvido para o escritório **Freire Advogados & Associados**, sob responsabilidade do advogado **Dr. Dylan Guilherme Teixeira Freire** (8 anos de experiência profissional).

## Estrutura do Pacote

1. `frontend/index.html`: Aplicação web completa com todas as fotografias reais da palestra na OAB/SP tratadas e integradas, 9 áreas de atuação interativas, repositório de atualizações jurídicas verificadas, blog jurídico editorial, mapa interativo e painel administrativo.
2. `backend/server.js`: Servidor Node.js / Express que protege a chave `GEMINI_API_KEY` no servidor, aplica limite de requisições (rate limiting), registra leads com consentimento LGPD e dispara notificações por e-mail (Nodemailer / SMTP).
3. `backend/package.json` e `backend/.env.example`: Dependências e variáveis de ambiente para ativação imediata em servidor de produção.

## Como Ativar as Integrações Externas em Produção

1. Na pasta `backend/`, copie `.env.example` para `.env` e configure:
   - `GEMINI_API_KEY`: Chave gratuita do Google AI Studio (https://aistudio.google.com/app/apikey) para o modelo `gemini-2.5-flash`.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`: Credenciais do servidor de e-mail para disparo automático de notificações de novos leads para `dylanfreireadvogado@gmail.com`.
2. Execute:
   ```bash
   cd backend
   npm install
   npm start
   ```
3. Credenciais do Painel Administrativo no Site:
   - **Usuário:** `dylanfreireadvogado@gmail.com`
   - **Senha:** `freire2026`
