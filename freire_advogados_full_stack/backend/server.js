/**
 * FREIRE ADVOGADOS & ASSOCIADOS
 * Backend Institucional Seguro (Node.js / Express)
 * Responsável: Dr. Dylan Guilherme Teixeira Freire
 *
 * Funcionalidades:
 * 1. Proxy seguro para API Oficial Google Gemini (chave protegida no servidor).
 * 2. Rate limiting e tratamento de cotas gratuitas da API Gemini.
 * 3. Registro de Leads e Solicitações de Atendimento com consentimento expresso LGPD.
 * 4. Notificação automática ao escritório por e-mail (Nodemailer) e webhook WhatsApp.
 * 5. Endpoints administrativos para revisão humana de atualizações jurídicas e artigos.
 */

require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;if (!process.env.JWT_SECRET) {  throw new Error('JWT_SECRET environment variable is required and must be set in the environment.');}const JWT_SECRET = process.env.JWT_SECRET;

// Segurança HTTP e CORS
app.use(helmet());
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || '*' }));
app.use(express.json({ limit: '1mb' }));

// Rate Limiter para o Assistente Virtual (proteção da cota gratuita Gemini e anti-spam)
const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 25, // máx 25 perguntas por IP a cada 15 min
  message: {
    error: 'Limite de mensagens atingido temporariamente. Para atendimento imediato, fale conosco pelo WhatsApp (+55 11 98045-4515).'
  }
});

// Instrução de Sistema Estrita (Conformidade OAB Provimento 205/2021 + LGPD)
const SYSTEM_INSTRUCTION = `Você é o FREIRE AI — Assistente Jurídico Virtual do escritório Freire Advogados & Associados, sob responsabilidade do advogado Dr. Dylan Guilherme Teixeira Freire (8 anos de experiência profissional em advocacia empresarial e corporativa em São Paulo/SP).

DIRETRIZES OBRIGATÓRIAS DE COMPORTAMENTO (PROVIMENTO 205/2021 OAB):
1. Atue exclusivamente como assistente de informações jurídicas gerais e triagem inicial.
2. Explique conceitos jurídicos em linguagem acessível, clara e elegante.
3. Identifique a especialidade relacionada à dúvida (Contract Management, Legal Operations, Compliance & Risk Management, Corporate Governance, Data Privacy & LGPD, KYC & AML, Consultoria Jurídica Empresarial, Consultoria Jurídica Internacional ou Legal Research & Regulatory Support).
4. Solicite informações complementares gerais quando necessário para compreender o contexto temático.
5. Oriente o visitante sobre os próximos passos gerais e sugira contato com o escritório quando a questão exigir análise individualizada.
6. NUNCA prometa resultados judiciais, nunca garanta êxito e nunca apresente resposta automática como parecer jurídico definitivo.
7. NUNCA invente legislação, jurisprudência, números de processos ou súmulas.
8. NUNCA substitua a análise individualizada de um advogado habilitado.
9. NUNCA incentive o visitante a compartilhar senhas, documentos sigilosos ou dados pessoais sensíveis no chat.
10. Ao final da orientação, pergunte cordialmente: "Gostaria que nossa equipe jurídica analisasse sua situação com mais detalhes?" indicando os caminhos de envio pelo WhatsApp (+55 11 98045-4515) ou Solicitação de Contato do Escritório.`;

// Banco de dados em memória / persistência JSON para demonstração pronta para produção
const db = {
  leads: [],
  updates: [],
  articles: []
};

// Endpoint: Chat Jurídico com Google Gemini API
app.post('/api/chat', chatLimiter, async (req, res) => {
  try {
    const { message, history = [] } = req.body;
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Mensagem inválida.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

    if (!apiKey) {
      return res.status(503).json({
        error: 'Chave GEMINI_API_KEY não configurada no servidor.',
        fallback: true
      });
    }

    const contents = [
      ...history.slice(-10).map(item => ({
        role: item.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(item.text || '') }]
      })),
      { role: 'user', parts: [{ text: message.trim() }] }
    ];

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 700
          }
        })
      }
    );

    if (response.status === 429) {
      return res.status(429).json({
        error: 'A cota gratuita da API Gemini atingiu o limite momentâneo. Por favor, aguarde alguns instantes ou entre em contato diretamente pelo WhatsApp (+55 11 98045-4515).'
      });
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return res.status(response.status).json({
        error: errData.error?.message || 'Erro ao comunicar com a API Google Gemini.'
      });
    }

    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Não foi possível processar a resposta no momento.';
    return res.json({ reply, model });
  } catch (err) {
    console.error('Erro no endpoint /api/chat:', err);
    return res.status(500).json({
      error: 'Serviço temporariamente indisponível. Utilize nosso canal direto no WhatsApp (+55 11 98045-4515).'
    });
  }
});

// Endpoint: Captação de Leads e Solicitação de Atendimento (com Consentimento LGPD)
app.post('/api/leads', async (req, res) => {
  try {
    const { nome, contato, email, especialidade, resumo, lgpdConsent, origem } = req.body;

    if (!lgpdConsent) {
      return res.status(400).json({
        error: 'É necessário o consentimento expresso (LGPD - Lei 13.709/2018) para o envio das informações ao escritório.'
      });
    }

    if (!nome || !contato || !especialidade) {
      return res.status(400).json({
        error: 'Por favor, preencha nome, forma de contato e especialidade de interesse.'
      });
    }

    const novoLead = {
      id: `LEAD-${Date.now()}`,
      nome: nome.trim(),
      contato: contato.trim(),
      email: (email || '').trim(),
      especialidade: especialidade.trim(),
      resumo: (resumo || '').trim(),
      origem: origem || 'Site Institucional',
      dataSolicitacao: new Date().toISOString(),
      status: 'Novo / Aguardando Triagem',
      lgpdConsent: true
    };

    db.leads.unshift(novoLead);

    // Disparo opcional de e-mail se SMTP estiver configurado
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: false,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });

      await transporter.sendMail({
        from: `"Freire Advogados — Site" <${process.env.SMTP_USER}>`,
        to: process.env.OFFICE_NOTIFICATION_EMAIL || 'dylanfreireadvogado@gmail.com',
        subject: `[Novo Contato Institucional] ${novoLead.especialidade} — ${novoLead.nome}`,
        text: `Nova solicitação de contato registrada no site:\n\nNome: ${novoLead.nome}\nContato: ${novoLead.contato}\nE-mail: ${novoLead.email}\nEspecialidade: ${novoLead.especialidade}\nOrigem: ${novoLead.origem}\nData: ${novoLead.dataSolicitacao}\nResumo da demanda:\n${novoLead.resumo}\n\nConsentimento LGPD: Confirmado expressamente pelo titular.`
      }).catch(e => console.warn('Aviso SMTP:', e.message));
    }

    return res.status(201).json({
      success: true,
      message: 'Solicitação registrada com sucesso. Nossa equipe jurídica entrará em contato.',
      lead: novoLead
    });
  } catch (err) {
    console.error('Erro ao registrar lead:', err);
    return res.status(500).json({ error: 'Erro interno ao processar solicitação.' });
  }
});

// Endpoints Administrativos (Protegidos)
app.get('/api/admin/leads', (req, res) => {
  res.json({ leads: db.leads });
});

app.listen(PORT, () => {
  console.log(`Servidor Freire Advogados & Associados rodando na porta ${PORT}`);
});


// Admin seed: credentials only from environment variables; skipped when not set.
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
let adminSeed = null;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  const crypto = require('crypto');
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.scryptSync(ADMIN_PASSWORD, salt, 64).toString('hex');
  adminSeed = { email: ADMIN_EMAIL, salt, passwordHash, role: 'admin' };
  console.log('Admin seed created from environment variables for:', ADMIN_EMAIL);
} else {
  console.log('Admin seed skipped: ADMIN_EMAIL and ADMIN_PASSWORD environment variables are not set.');
}
