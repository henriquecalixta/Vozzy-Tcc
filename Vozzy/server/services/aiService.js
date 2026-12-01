// ============================================
// VOZZY - Serviço de IA (Groq)
// ============================================
// Gera descrição musical + identifica gêneros via Groq API.
// Resposta JSON estruturada: { descricao, generos }

const env = require('../config/env');

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Cache em memória para descrições já geradas (evita resultados diferentes por refresh)
const descriptionCache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 horas

const SYSTEM_PROMPT = `Você é um crítico musical poético e culto, especializado em música brasileira e internacional.

Ao receber o nome de uma música, seu artista e opcionalmente o álbum, você deve retornar EXATAMENTE um objeto JSON válido com as seguintes chaves:

1. "descricao": Um parágrafo eloquente em português (BR) que inclua:
   - Um breve contexto histórico ou curiosidade sobre a música.
   - Uma análise do significado lírico e emocional.
   - O que a música retrata ou inspira no ouvinte.
   - Seja literário, mas acessível. Máximo de 4-5 frases. Não use listas.

2. "generos": Um array de strings com os 2-3 gêneros musicais mais precisos para a faixa.
   - Exemplo: ["Sertanejo", "Arrocha"] ou ["Pop", "Synth Pop"]
   - Use nomes de gêneros reconhecidos internacionalmente.
   - Seja específico quando possível (ex: "MPB" em vez de apenas "Pop").

IMPORTANTE: Retorne APENAS o objeto JSON, sem markdown, sem \`\`\`json, sem texto antes ou depois. Apenas o JSON puro.`;

/**
 * Gera descrição musical + gêneros via Groq API.
 * @param {string} trackTitle
 * @param {string} trackArtist
 * @param {string} [trackAlbum]
 * @returns {Promise<{descricao: string, generos: string[]}>}
 */
async function generateMusicDescription(trackTitle, trackArtist, trackAlbum) {
  const userPrompt = `Música: "${trackTitle}" — Artista: ${trackArtist}${trackAlbum ? ` — Álbum: ${trackAlbum}` : ''}`;

  // Verifica cache
  const cacheKey = `${trackTitle}|||${trackArtist}`.toLowerCase().trim();
  const cached = descriptionCache.get(cacheKey);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    console.log(`[Groq] Cache hit: "${trackTitle}" por ${trackArtist}`);
    return cached.data;
  }

  if (!env.GROQ_API_KEY) {
    console.warn('[Groq] GROQ_API_KEY não configurada. Usando fallback.');
    const fallback = {
      descricao: generateFallbackDescription(trackTitle, trackArtist),
      generos: [],
    };
    descriptionCache.set(cacheKey, { data: fallback, time: Date.now() });
    return fallback;
  }

  try {
    const response = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'qwen/qwen3.8-27b',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 500,
        temperature: 0.3,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const errMsg = err.error?.message || `HTTP ${response.status}`;
      console.error(`[Groq] Erro ${response.status}: ${errMsg}`);
      throw new Error(errMsg);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim();

    if (!content) {
      throw new Error('Resposta vazia da API Groq');
    }

    // Parse do JSON retornado pela IA
    const parsed = JSON.parse(content);

    // Validação da estrutura
    const descricao = typeof parsed.descricao === 'string'
      ? parsed.descricao
      : generateFallbackDescription(trackTitle, trackArtist);

    const generos = Array.isArray(parsed.generos)
      ? parsed.generos.filter(g => typeof g === 'string').slice(0, 3)
      : [];

    console.log(`[Groq] ✅ Descrição gerada (${descricao.length} chars) + ${generos.length} gêneros: ${generos.join(', ')}`);

    const result = { descricao, generos };
    descriptionCache.set(cacheKey, { data: result, time: Date.now() });
    return result;
  } catch (err) {
    console.error('[Groq] Falha:', err.message);

    // Se for erro de parse JSON, tenta extrair do texto
    if (err instanceof SyntaxError) {
      return tryExtractFromText(content, trackTitle, trackArtist);
    }

    const fallback = {
      descricao: generateFallbackDescription(trackTitle, trackArtist),
      generos: [],
    };
    descriptionCache.set(cacheKey, { data: fallback, time: Date.now() });
    return fallback;
  }
}

/**
 * Tenta extrair descrição e gêneros de uma resposta que não é JSON válido.
 */
function tryExtractFromText(text, title, artist) {
  const fallback = {
    descricao: generateFallbackDescription(title, artist),
    generos: [],
  };
  if (!text) {
    return fallback;
  }

  // Tenta encontrar JSON no texto
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        descricao: parsed.descricao || generateFallbackDescription(title, artist),
        generos: Array.isArray(parsed.generos) ? parsed.generos.slice(0, 3) : [],
      };
    } catch {
      //继续 below
    }
  }

  // Fallback: usa o texto inteiro como descrição
  return fallback;
}

/**
 * Descrição fallback quando a IA está indisponível.
 */
function generateFallbackDescription(title, artist) {
  return `"${title}" de ${artist} é uma música que conquista ouvintes ao redor do mundo. Com sua sonoridade envolvente e letra cativante, ela retrata sentimentos universais que ressoam em quem a escuta. Uma experiência musical que vale a pena explorar com atenção e sensibilidade.`;
}

module.exports = { generateMusicDescription };
