import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import http from 'http';
import dns from 'dns/promises';
import net from 'net';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// Shared Gemini server-side client (never exposed to browser)
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ============================================================================
// SSRF & Input Sanitization Guards
// ============================================================================

function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('::ffff:')) {
    const v4 = normalized.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIPv4(v4);
  }
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
  if (normalized.startsWith('fe80:') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // link-local fe80::/10
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIPv4(ip);
  if (version === 6) return isPrivateOrReservedIPv6(ip);
  return true;
}

async function validateExternalUrl(rawUrl: string, requireHttps = false): Promise<URL> {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  if (requireHttps && parsed.protocol !== 'https:') {
    throw new Error('URL_HTTPS_REQUIRED');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('URL_PROTOCOL_INVALID');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('URL_HOST_BLOCKED');
  }
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) throw new Error('URL_HOST_BLOCKED');
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('URL_HOST_UNRESOLVABLE');
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error('URL_HOST_BLOCKED');
    }
  }
  return parsed;
}

async function safeFetchWithRedirectGuard(
  rawUrl: string,
  options: { maxBytes: number; timeoutMs: number; accept?: string }
): Promise<{ ok: boolean; status: number; contentType: string; buffer: Buffer; finalUrl: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop < 3; hop++) {
    const parsed = await validateExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      const res = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AdLabPedagogicalBot/1.0)',
          Accept: options.accept || 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) break;
        currentUrl = new URL(location, parsed).toString();
        continue;
      }
      const contentType = res.headers.get('content-type') || '';
      const reader = res.body?.getReader();
      if (!reader) {
        return { ok: res.ok, status: res.status, contentType, buffer: Buffer.alloc(0), finalUrl: parsed.toString() };
      }
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > options.maxBytes) {
            chunks.push(value.subarray(0, Math.max(0, options.maxBytes - (total - value.byteLength))));
            await reader.cancel();
            break;
          }
          chunks.push(value);
        }
      }
      return {
        ok: res.ok,
        status: res.status,
        contentType,
        buffer: Buffer.concat(chunks),
        finalUrl: parsed.toString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('TOO_MANY_REDIRECTS');
}

function stripHtmlAndDecode(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPublicMetadata(html: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaDescMatch =
    html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i) ||
    html.match(/<meta[^>]*content=["']([\s\S]*?)["'][^>]*name=["']description["'][^>]*>/i);
  const ogTitleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i);
  const ogDescMatch = html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([\s\S]*?)["'][^>]*>/i);
  const h1Matches = Array.from(html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)).map((m) => stripHtmlAndDecode(m[1])).filter(Boolean);
  const h2Matches = Array.from(html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)).map((m) => stripHtmlAndDecode(m[1])).filter(Boolean);

  return {
    title: titleMatch ? stripHtmlAndDecode(titleMatch[1]).slice(0, 180) : '',
    description: metaDescMatch ? stripHtmlAndDecode(metaDescMatch[1]).slice(0, 320) : '',
    ogTitle: ogTitleMatch ? stripHtmlAndDecode(ogTitleMatch[1]).slice(0, 180) : '',
    ogDescription: ogDescMatch ? stripHtmlAndDecode(ogDescMatch[1]).slice(0, 320) : '',
    headings: [...h1Matches.slice(0, 3), ...h2Matches.slice(0, 5)].slice(0, 8),
  };
}

function sanitizeText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return stripHtmlAndDecode(val).slice(0, maxLen);
}

// ============================================================================
// Route 1: POST /api/brand/analyze-url
// ============================================================================

app.post('/api/brand/analyze-url', async (req, res) => {
  try {
    const body = req.body || {};
    const websiteUrl = sanitizeText(body.websiteUrl, 400);
    const socialLinks = {
      facebook: sanitizeText(body.socialLinks?.facebook, 300),
      instagram: sanitizeText(body.socialLinks?.instagram, 300),
      tiktok: sanitizeText(body.socialLinks?.tiktok, 300),
      linkedin: sanitizeText(body.socialLinks?.linkedin, 300),
      youtube: sanitizeText(body.socialLinks?.youtube, 300),
    };
    const brandNotes = sanitizeText(body.brandNotes, 1200);
    const geoZone = sanitizeText(body.geoZone, 180);
    const monthlyBudget = Number(body.monthlyBudget) > 0 ? Number(body.monthlyBudget) : 350;
    const currency =
      body.currency === 'XOF' || body.currency === 'USD' ? body.currency : 'EUR';
    const currencyRate = currency === 'XOF' ? 655.957 : currency === 'USD' ? 1.08 : 1;
    const displayBudget =
      currency === 'XOF'
        ? `${Math.round(monthlyBudget * currencyRate).toLocaleString('fr-FR')} FCFA`
        : currency === 'USD'
          ? `${(monthlyBudget * currencyRate).toFixed(0)} USD`
          : `${monthlyBudget} EUR`;

    if (!websiteUrl && !brandNotes && !Object.values(socialLinks).some(Boolean)) {
      res.status(400).json({
        error: "Veuillez renseigner au moins l'URL du site web, un lien social ou une description de l'entreprise.",
      });
      return;
    }

    let scrapeStatus: 'success' | 'partial_fallback' = 'partial_fallback';
    let scrapedMeta = {
      title: '',
      description: '',
      ogTitle: '',
      ogDescription: '',
      headings: [] as string[],
    };
    const assumptions: string[] = [];

    if (websiteUrl) {
      try {
        const result = await safeFetchWithRedirectGuard(websiteUrl, {
          maxBytes: 250 * 1024,
          timeoutMs: 6000,
        });
        if (result.ok && result.contentType.includes('text/html')) {
          const html = result.buffer.toString('utf-8');
          scrapedMeta = extractPublicMetadata(html);
          if (scrapedMeta.title || scrapedMeta.description || scrapedMeta.headings.length > 0) {
            scrapeStatus = 'success';
          } else {
            assumptions.push("Le site a répondu mais expose peu de balises HTML publiques (rendu JavaScript probable). Analyse complétée par les notes et liens fournis.");
          }
        } else {
          assumptions.push(`Accès public restreint (HTTP ${result.status}). Le diagnostic s'appuie sur le nom de domaine, les liens sociaux et vos notes contextuelles.`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erreur réseau';
        if (msg === 'URL_HOST_BLOCKED' || msg === 'URL_PROTOCOL_INVALID') {
          res.status(400).json({ error: "L'URL saisie n'est pas une adresse web publique valide (http/https)." });
          return;
        }
        assumptions.push("Lecture directe du site bloquée ou expirée. Repli transparent sur l'analyse des liens saisis et des notes fournies.");
      }
    } else {
      assumptions.push("Aucune URL principale renseignée : synthèse basée sur les liens sociaux et la description libre.");
    }

    if (Object.values(socialLinks).some(Boolean)) {
      assumptions.push("Les plateformes sociales (Instagram, TikTok, Facebook, LinkedIn) bloquent la lecture automatisée : leurs signaux sont inférés à partir des identifiants d'URL et du positionnement.");
    }

    const ai = getGeminiClient();

    const prompt = `Tu es un Directeur Média & Stratège Meta Ads / Growth Senior. Analyse cette entreprise réelle à partir des données publiques récupérées et du contexte étudiant pour produire en français un blueprint complet et immédiatement exécutable :
1) Une Fiche d'Identité Marketing structurée
2) Un Plan de Campagne Publicitaire Ultra-Détaillé couvrant :
   - Les 3 phases Media Buying : Testing (ABO, test créatives & audiences), Retargeting (MOFU/BOFU visiteurs 30j, engagement 60j, panier/leads 14j + exclusions strictes) et Scaling (CBO, règle des +20% max / 48h).
   - 3 ensembles de publicités détaillés (Testing Core, Testing Lookalike/Large, Retargeting Chaud) avec budgets quotidiens en EUR (pivot interne) adaptés au budget total de ${monthlyBudget} EUR (équivalent ${displayBudget} en ${currency}), placements, critères d'arrêt (kill-switch) et règles de scaling.
   - 4 audiences détaillées (Core, Custom Retargeting, Lookalike, Exclusions) avec tailles numériques réalistes.
   - 4 créatives distinctes "Andromeda-ready" (Bénéfice/Offre, Preuve sociale, Problème/Douleur, Usage/Démonstration) avec format, hook, texte principal prêt à publier, titre, CTA, idée visuelle et utmContent.
3) Des benchmarks numériques réalistes (benchmarks) propres à ce secteur, cette zone géographique (${geoZone || 'France / Francophonie'}) et ce panier moyen, ainsi qu'une projection indicative pour ${monthlyBudget} EUR (${displayBudget}).

Données collectées :
- URL site web : ${websiteUrl || 'Non fournie'}
- Titre page : ${scrapedMeta.title || 'Non accessible'}
- Meta description : ${scrapedMeta.description || 'Non accessible'}
- OG Title : ${scrapedMeta.ogTitle || 'Non accessible'}
- OG Description : ${scrapedMeta.ogDescription || 'Non accessible'}
- Titres H1/H2 : ${scrapedMeta.headings.join(' | ') || 'Non accessibles'}
- Liens sociaux : ${JSON.stringify(socialLinks)}
- Zone géographique : ${geoZone || 'France / Francophonie'}
- Devise d'affichage souhaitée : ${currency}
- Budget mensuel cible : ${monthlyBudget} EUR (${displayBudget})
- Notes étudiant (activité / offre / panier moyen) : ${brandNotes || 'Aucune note supplémentaire'}

Contraintes strictes pour les valeurs numériques :
- Tous les champs monétaires suffixés *Eur (suggestedAovEur, recommendedDailyBudgetEur, targetCpmEur, targetCpcEur, maxCpaEur, optimalDailyBudgetPer100kEur) doivent être exprimés en EUR (pivot numérique interne), réalistes par rapport à la zone géo (ex. CPM 2.5–6 € en Afrique de l'Ouest/UEMOA, 5–14 € en France/Europe, 8–22 € en Amérique du Nord).
- CreativeAngle doit être exactement l'un de : "Bénéfice/Offre" | "Preuve sociale" | "Problème/Douleur" | "Usage/Démonstration" | "Identité/Culture".
- Format doit être exactement l'un de : "Image Unique" | "Carrousel" | "Vidéo Courte".
- Placement doit être exactement l'un de : "Automatique Advantage+" | "Feeds Facebook & Instagram" | "Stories & Reels".
- CTA doit être exactement l'un de : "Acheter" | "En savoir plus" | "Réserver" | "S'inscrire" | "Obtenir un devis".`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            companyName: { type: Type.STRING },
            sector: { type: Type.STRING },
            suggestedScenarioType: { type: Type.STRING, description: 'ecommerce | restaurant | b2b' },
            suggestedAovEur: { type: Type.NUMBER },
            positioning: { type: Type.STRING },
            offerSummary: { type: Type.STRING },
            targetAudiences: { type: Type.ARRAY, items: { type: Type.STRING } },
            marketingAngles: { type: Type.ARRAY, items: { type: Type.STRING } },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
            benchmarks: {
              type: Type.OBJECT,
              properties: {
                targetCpmEur: { type: Type.NUMBER },
                targetCtrPercent: { type: Type.NUMBER },
                targetCpcEur: { type: Type.NUMBER },
                targetCvrPercent: { type: Type.NUMBER },
                maxCpaEur: { type: Type.NUMBER },
                breakEvenRoas: { type: Type.NUMBER },
                targetRoas: { type: Type.NUMBER },
                targetOrganicCtrPercent: { type: Type.NUMBER },
                targetPaidSocialSharePercent: { type: Type.NUMBER },
                optimalDailyBudgetPer100kEur: { type: Type.NUMBER },
              },
              required: [
                'targetCpmEur',
                'targetCtrPercent',
                'targetCpcEur',
                'targetCvrPercent',
                'maxCpaEur',
                'breakEvenRoas',
                'targetRoas',
                'targetOrganicCtrPercent',
                'targetPaidSocialSharePercent',
                'optimalDailyBudgetPer100kEur',
              ],
            },
            campaignPlan: {
              type: Type.OBJECT,
              properties: {
                smartObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
                personas: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      profile: { type: Type.STRING },
                      painPoint: { type: Type.STRING },
                      trigger: { type: Type.STRING },
                    },
                    required: ['name', 'profile', 'painPoint', 'trigger'],
                  },
                },
                funnel: {
                  type: Type.OBJECT,
                  properties: {
                    tofu: { type: Type.STRING },
                    mofu: { type: Type.STRING },
                    bofu: { type: Type.STRING },
                  },
                  required: ['tofu', 'mofu', 'bofu'],
                },
                creativeHooks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      angle: { type: Type.STRING },
                      hook: { type: Type.STRING },
                      visualIdea: { type: Type.STRING },
                    },
                    required: ['angle', 'hook', 'visualIdea'],
                  },
                },
                mediaPhases: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      phase: { type: Type.STRING, description: 'Testing | Retargeting | Scaling' },
                      campaignName: { type: Type.STRING },
                      objective: { type: Type.STRING, description: 'Ventes | Prospects | Trafic | Notoriété | Engagement' },
                      budgetOptimization: { type: Type.STRING, description: 'ABO | CBO' },
                      budgetSharePercent: { type: Type.NUMBER },
                      recommendedDailyBudgetEur: { type: Type.NUMBER },
                      placement: { type: Type.STRING },
                      audienceFocus: { type: Type.STRING },
                      killSwitchRule: { type: Type.STRING },
                      scalingRule: { type: Type.STRING },
                    },
                    required: [
                      'phase',
                      'campaignName',
                      'objective',
                      'budgetOptimization',
                      'budgetSharePercent',
                      'recommendedDailyBudgetEur',
                      'placement',
                      'audienceFocus',
                      'killSwitchRule',
                      'scalingRule',
                    ],
                  },
                },
                audienceStrategy: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      type: { type: Type.STRING, description: 'Principale (Core) | Personnalisée (Custom) | Similaire (Lookalike)' },
                      funnelStage: { type: Type.STRING, description: 'TOFU | MOFU | BOFU' },
                      details: { type: Type.STRING },
                      exclusions: { type: Type.STRING },
                      estimatedSize: { type: Type.STRING },
                      numericSize: { type: Type.NUMBER },
                    },
                    required: ['name', 'type', 'funnelStage', 'details', 'exclusions', 'estimatedSize', 'numericSize'],
                  },
                },
                creativeMatrix: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      phase: { type: Type.STRING, description: 'Testing | Retargeting' },
                      format: { type: Type.STRING },
                      creativeAngle: { type: Type.STRING },
                      hook: { type: Type.STRING },
                      primaryText: { type: Type.STRING },
                      headline: { type: Type.STRING },
                      cta: { type: Type.STRING },
                      visualIdea: { type: Type.STRING },
                      utmContent: { type: Type.STRING },
                    },
                    required: [
                      'name',
                      'phase',
                      'format',
                      'creativeAngle',
                      'hook',
                      'primaryText',
                      'headline',
                      'cta',
                      'visualIdea',
                      'utmContent',
                    ],
                  },
                },
                retargetingPlaybook: {
                  type: Type.OBJECT,
                  properties: {
                    windows: { type: Type.ARRAY, items: { type: Type.STRING } },
                    exclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    sequenceSummary: { type: Type.STRING },
                  },
                  required: ['windows', 'exclusions', 'sequenceSummary'],
                },
                testingProtocol: { type: Type.ARRAY, items: { type: Type.STRING } },
                scalingProtocol: { type: Type.ARRAY, items: { type: Type.STRING } },
                utmConvention: {
                  type: Type.OBJECT,
                  properties: {
                    source: { type: Type.STRING },
                    medium: { type: Type.STRING },
                    campaignExample: { type: Type.STRING },
                    contentExample: { type: Type.STRING },
                  },
                  required: ['source', 'medium', 'campaignExample', 'contentExample'],
                },
                dailyMilestones: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'smartObjectives',
                'personas',
                'funnel',
                'creativeHooks',
                'mediaPhases',
                'audienceStrategy',
                'creativeMatrix',
                'retargetingPlaybook',
                'testingProtocol',
                'scalingProtocol',
                'utmConvention',
                'dailyMilestones',
              ],
            },
            realWorldProjection: {
              type: Type.OBJECT,
              properties: {
                cpmRangeEur: { type: Type.STRING },
                ctrRangePercent: { type: Type.STRING },
                cpcRangeEur: { type: Type.STRING },
                roasRange: { type: Type.STRING },
                estimatedClicks: { type: Type.STRING },
                estimatedConversions: { type: Type.STRING },
                variationFactors: { type: Type.ARRAY, items: { type: Type.STRING } },
                disclaimer: { type: Type.STRING },
              },
              required: [
                'cpmRangeEur',
                'ctrRangePercent',
                'cpcRangeEur',
                'roasRange',
                'estimatedClicks',
                'estimatedConversions',
                'variationFactors',
                'disclaimer',
              ],
            },
          },
          required: [
            'companyName',
            'sector',
            'suggestedScenarioType',
            'suggestedAovEur',
            'positioning',
            'offerSummary',
            'targetAudiences',
            'marketingAngles',
            'strengths',
            'weaknesses',
            'benchmarks',
            'campaignPlan',
            'realWorldProjection',
          ],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error('EMPTY_GEMINI_RESPONSE');
    }
    const parsed = JSON.parse(rawText);

    res.json({
      ...parsed,
      scrapeStatus,
      assumptions,
      scrapedTitle: scrapedMeta.title || scrapedMeta.ogTitle || '',
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur analyse marque';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: "La clé API Gemini n'est pas configurée côté serveur. Vérifiez le panneau Settings > Secrets.",
      });
      return;
    }
    res.status(500).json({ error: `Échec de l'analyse de l'entreprise : ${message}` });
  }
});

// ============================================================================
// Route 2: POST /api/creative/analyze (Multimodal Andromeda Analysis)
// ============================================================================

app.post('/api/creative/analyze', async (req, res) => {
  try {
    const body = req.body || {};
    const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
    const imageUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    const primaryText = sanitizeText(body.primaryText, 1000);
    const headline = sanitizeText(body.headline, 200);
    const cta = sanitizeText(body.cta, 80);
    const creativeAngle = sanitizeText(body.creativeAngle, 120);
    const scenarioContext = sanitizeText(body.scenarioContext, 500);
    const existingAds = Array.isArray(body.existingAds) ? body.existingAds.slice(0, 10) : [];

    if (!primaryText && !headline && !imageDataUrl && !imageUrl) {
      res.status(400).json({ error: 'Ajoutez au moins un visuel ou un texte publicitaire à analyser.' });
      return;
    }

    let imagePart: { inlineData: { mimeType: string; data: string } } | null = null;
    let imageSourceNote = 'Aucun visuel image raster fourni (évaluation basée sur le copywriting et le concept).';

    if (imageDataUrl.startsWith('data:image/')) {
      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
      if (match) {
        const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        imagePart = {
          inlineData: {
            mimeType,
            data: match[2],
          },
        };
        imageSourceNote = 'Image importée localement analysée en multimodal.';
      }
    } else if (imageUrl) {
      try {
        const fetched = await safeFetchWithRedirectGuard(imageUrl, {
          maxBytes: 4 * 1024 * 1024,
          timeoutMs: 6000,
          accept: 'image/png,image/jpeg,image/webp,image/gif,*/*;q=0.5',
        });
        if (fetched.ok && fetched.contentType.startsWith('image/')) {
          const cleanMime = fetched.contentType.split(';')[0].trim().toLowerCase();
          if (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(cleanMime)) {
            imagePart = {
              inlineData: {
                mimeType: cleanMime,
                data: fetched.buffer.toString('base64'),
              },
            };
            imageSourceNote = `Image URL (${imageUrl}) téléchargée et analysée en multimodal.`;
          }
        } else {
          imageSourceNote = `URL image renseignée (${imageUrl}), mais accès direct impossible : évaluation basée sur les textes et le contexte.`;
        }
      } catch {
        imageSourceNote = `URL image fournie (${imageUrl}) non récupérable par le serveur : évaluation sur les textes et l'angle créatif.`;
      }
    }

    const existingSummary = existingAds.length
      ? existingAds
          .map(
            (ad: { name?: string; creativeAngle?: string; headline?: string; primaryText?: string }, idx: number) =>
              `Annonce #${idx + 1}: Angle="${sanitizeText(ad.creativeAngle, 60)}" | Titre="${sanitizeText(ad.headline, 120)}" | Texte="${sanitizeText(ad.primaryText, 220)}"`
          )
          .join('\n')
      : 'Aucune autre annonce existante dans cette campagne (première créative).';

    const textPrompt = `Tu es l'algorithme d'évaluation créative Meta Ads inspiré du système "Andromeda" (diversité créative, compréhension multimodale image + copywriting, résistance à la fatigue publicitaire).
Évalue cette créative publicitaire en français avec exigence et précision pédagogique.

Contexte entreprise / offre :
${scenarioContext}

Créative à analyser :
- Angle créatif déclaré : ${creativeAngle || 'Non spécifié'}
- Texte principal : ${primaryText || '(vide)'}
- Titre : ${headline || '(vide)'}
- Bouton CTA : ${cta || 'En savoir plus'}
- Statut visuel : ${imageSourceNote}

Autres annonces déjà présentes dans le compte (pour calculer la DIVERSITÉ CRÉATIVE style Andromeda) :
${existingSummary}

Consignes d'évaluation :
1. visualClarityScore (0-100) : Lisibilité, hiérarchie visuelle, arrêt du scroll (si image absente, pénalise légèrement autour de 45-60).
2. copyImpactScore (0-100) : Force de l'accroche, clarté de la proposition de valeur, cohérence avec l'angle et le CTA.
3. offerFitScore (0-100) : Pertinence par rapport à la cible et l'offre du scénario/marque.
4. diversityScore (0-100) : Si aucune autre annonce n'existe, note entre 75-85 (base saine mais encore mono-angle). S'il y a d'autres annonces : note ÉLEVÉE (80-96) si l'angle, la promesse et le visuel sont complémentaires ; note BASSE (<55) et similarityAlert=true si l'annonce répète le même angle, les mêmes mots-clés ou la même promesse qu'une annonce existante (risque de cannibalisation et fatigue rapide).
5. overallScore (0-100) : Score global pondéré Andromeda.
6. fatigueResistance : "Faible" | "Moyenne" | "Élevée".
7. Donnez des retours concrets, actionnables pour un étudiant en Media Buying.`;

    const ai = getGeminiClient();
    const parts = imagePart ? [imagePart, { text: textPrompt }] : [{ text: textPrompt }];

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.NUMBER },
            visualClarityScore: { type: Type.NUMBER },
            copyImpactScore: { type: Type.NUMBER },
            offerFitScore: { type: Type.NUMBER },
            diversityScore: { type: Type.NUMBER },
            similarityAlert: { type: Type.BOOLEAN },
            fatigueResistance: { type: Type.STRING },
            comparedAnglesSummary: { type: Type.STRING },
            verdictHeadline: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedVariation: { type: Type.STRING },
          },
          required: [
            'overallScore',
            'visualClarityScore',
            'copyImpactScore',
            'offerFitScore',
            'diversityScore',
            'similarityAlert',
            'fatigueResistance',
            'comparedAnglesSummary',
            'verdictHeadline',
            'strengths',
            'improvements',
            'suggestedVariation',
          ],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) throw new Error('EMPTY_GEMINI_RESPONSE');
    const analysis = JSON.parse(rawText);

    res.json({
      ...analysis,
      hasImageAnalyzed: Boolean(imagePart),
      imageSourceNote,
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur analyse créative';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: "La clé API Gemini n'est pas configurée côté serveur. Vérifiez Settings > Secrets.",
      });
      return;
    }
    res.status(500).json({ error: `Échec de l'analyse Andromeda : ${message}` });
  }
});

// ============================================================================
// Route 3: POST /api/coach/analyze (IA Master Active Guidance)
// ============================================================================

app.post('/api/coach/analyze', async (req, res) => {
  try {
    const stateSummary = req.body?.stateSummary;
    const mode = req.body?.mode === 'ia_master' ? 'ia_master' : 'diagnostic';
    const userQuestion = sanitizeText(req.body?.userQuestion, 400);

    if (!stateSummary || typeof stateSummary !== 'object') {
      res.status(400).json({ error: 'Résumé de simulation manquant.' });
      return;
    }

    const ai = getGeminiClient();

    const prompt = `Tu es le Coach Pédagogique & IA Master d'un simulateur professionnel Meta Ads + Tracking Pixel/GA4 + Google Search Console.
Mode actif : ${mode === 'ia_master' ? 'IA MASTER (Guidage actif — propose des actions exécutables en 1 clic)' : 'MODE DIAGNOSTIC (Audit pédagogique précis)'}.
${userQuestion ? `Question spécifique de l'étudiant : "${userQuestion}"` : ''}

État actuel du simulateur (JSON) :
${JSON.stringify(stateSummary).slice(0, 8000)}

Règles métier strictes du simulateur :
1. Si pixelConnected == false ou ga4Connected == false : la priorité absolue est de connecter le tracking ('connect_tracking') sur le Mini-Site avant toute dépense média.
2. Si aucune campagne n'existe encore : proposer 'create_campaign' avec structure propre, ciblage adapté et paramètres UTM complets (utm_source, utm_medium, utm_campaign, utm_content).
3. Si une publicité active n'a pas de paramètres UTM valides (hasValidUtm == false) : le trafic tombe en Unassigned/Direct dans GA4 -> proposer 'fix_utm'.
4. Si une publicité a une répétition > 2.8 ou une faible diversité créative Andromeda (<65) -> proposer 'refresh_creative' avec un nouvel angle distinct.
5. Si une campagne est Active (sortie d'apprentissage >= 50 conversions/7j) avec bon ROAS (>2.2) -> proposer 'scale_budget_safe' (augmentation strictement <= 20% pour éviter le reset d'apprentissage !).
6. Si GSC a des pages non indexées (/collection-capsule ou autre avec status != 'Indexed') ou un faible CTR organique -> proposer 'fix_gsc_seo'.

Retourne au maximum 4 recommandations prioritaires et directement actionnables avec des paramètres réalistes dans payload.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            summary: { type: Type.STRING },
            diagnosticPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  priority: { type: Type.STRING, description: 'critique | haute | optimisation' },
                  rationale: { type: Type.STRING },
                  expectedImpact: { type: Type.STRING },
                  actionType: {
                    type: Type.STRING,
                    description: 'connect_tracking | create_campaign | fix_utm | refresh_creative | scale_budget_safe | fix_gsc_seo',
                  },
                  targetTab: { type: Type.STRING, description: 'brief | minisite | meta | ga4 | gsc' },
                  actionLabel: { type: Type.STRING },
                  payload: {
                    type: Type.OBJECT,
                    properties: {
                      campaignName: { type: Type.STRING },
                      objective: { type: Type.STRING },
                      dailyBudgetEur: { type: Type.NUMBER },
                      audienceType: { type: Type.STRING },
                      adHeadline: { type: Type.STRING },
                      adPrimaryText: { type: Type.STRING },
                      creativeAngle: { type: Type.STRING },
                      utmCampaign: { type: Type.STRING },
                      targetPagePath: { type: Type.STRING },
                    },
                  },
                },
                required: [
                  'id',
                  'title',
                  'priority',
                  'rationale',
                  'expectedImpact',
                  'actionType',
                  'targetTab',
                  'actionLabel',
                ],
              },
            },
          },
          required: ['headline', 'summary', 'diagnosticPoints', 'recommendations'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) throw new Error('EMPTY_GEMINI_RESPONSE');
    const data = JSON.parse(rawText);
    res.json({
      ...data,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur coach IA';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: "La clé API Gemini n'est pas configurée côté serveur. Vérifiez Settings > Secrets.",
      });
      return;
    }
    res.status(500).json({ error: `Échec de l'analyse IA Master : ${message}` });
  }
});

// ============================================================================
// Route 4: POST /api/bilan/webhook (Safe Teacher Assessment Relay)
// ============================================================================

app.post('/api/bilan/webhook', async (req, res) => {
  try {
    const webhookUrl = sanitizeText(req.body?.webhookUrl, 500);
    const payload = req.body?.payload;

    if (!webhookUrl || !payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'URL du webhook et contenu du bilan requis.' });
      return;
    }

    const parsed = await validateExternalUrl(webhookUrl, true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const upstream = await fetch(parsed.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'AdLab-Simulator-Webhook/1.0',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      res.json({
        delivered: upstream.ok,
        status: upstream.status,
        deliveredAt: new Date().toISOString(),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erreur webhook';
    if (msg === 'URL_HTTPS_REQUIRED') {
      res.status(400).json({ error: 'Le webhook enseignant doit utiliser le protocole HTTPS.' });
      return;
    }
    if (msg === 'URL_HOST_BLOCKED' || msg === 'URL_PROTOCOL_INVALID') {
      res.status(400).json({ error: "Adresse de webhook non autorisée ou invalide." });
      return;
    }
    res.status(502).json({ error: `Impossible de joindre le webhook : ${msg}` });
  }
});

// ============================================================================
// Route 5: POST /api/evaluation/grade (AI Grading for Mêlée Evaluation)
// ============================================================================

app.post('/api/evaluation/grade', async (req, res) => {
  try {
    const body = req.body || {};
    const program = sanitizeText(body.program, 50) || 'Marketing Digital';
    const answers = body.answers || {};

    const briefAnalysis = sanitizeText(answers.briefAnalysis, 1500);
    const metaAdsAnalysis = sanitizeText(answers.metaAdsAnalysis, 1500);
    const analyticsAnalysis = sanitizeText(answers.analyticsAnalysis, 1500);
    const causesAndConsequences = sanitizeText(answers.causesAndConsequences, 1500);
    const recommendedActions = sanitizeText(answers.recommendedActions, 1500);

    const ai = getGeminiClient();

    const prompt = `Tu es un Enseignant Expert en Marketing Digital, Media Buying et Data Analytics.
Évalue la copie d'un(e) apprenant(e) en filière "${program}" pour une épreuve d'évaluation de mêlée de 30 minutes.
L'épreuve présente des données analytiques pêle-mêle (Brief d'entreprise, Meta Ads, Analytics GA4/GSC).

Réponses de l'apprenant :
1) Analyse du Brief & Positionnement : "${briefAnalysis || '(Non répondu)'}"
2) Analyse des Campagnes Meta Ads (Budgets, ABO/CBO, Cibles, Créatives) : "${metaAdsAnalysis || '(Non répondu)'}"
3) Analyse des Données Analytiques (Trafic, Tracking, SEO/GSC) : "${analyticsAnalysis || '(Non répondu)'}"
4) Diagnostic des Causes & Conséquences : "${causesAndConsequences || '(Non répondu)'}"
5) Pistes de Solutions & Recommandations : "${recommendedActions || '(Non répondu)'}"

Consignes d'évaluation :
- Note globale sur 100 (score100) objective et nuancée.
- Rédige un "officialCorrectionType" (Corrigé type officiel et détaillé expliquant ce qu'il fallait répondre, les bonnes pratiques de media buying, l'interprétation des KPI, l'arbitrage ABO/CBO et le tracking).
- Liste 3 à 4 points forts (strengths).
- Liste 2 à 3 axes d'amélioration (improvements).
Réponds impérativement en JSON structuré.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score100: { type: Type.NUMBER },
            officialCorrectionType: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['score100', 'officialCorrectionType', 'strengths', 'improvements'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) throw new Error('EMPTY_GEMINI_RESPONSE');
    const parsed = JSON.parse(rawText);

    res.json({
      ...parsed,
      gradedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur notation IA';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({ error: "La clé API Gemini n'est pas configurée côté serveur." });
      return;
    }
    res.status(500).json({ error: `Échec de la notation IA de mêlée : ${message}` });
  }
});

// ============================================================================
// Route 6: POST /api/bilan/grade (AI Grading for Standard Scenario Submissions)
// ============================================================================

app.post('/api/bilan/grade', async (req, res) => {
  try {
    const submission = req.body?.submission || {};
    const ai = getGeminiClient();

    const prompt = `Tu es un Enseignant Expert en Marketing Digital. Évalue la soumission de bilan d'un étudiant sur le simulateur Meta Ads & Analytics.
Données de soumission :
- Scénario : ${submission.scenarioSummary?.scenarioName || 'Général'}
- Étudiant : ${submission.student?.fullName || 'Apprenant'} (${submission.student?.program || ''})
- Score calculé brut : ${submission.score?.total || 0}/100
- Campagnes Meta : ${JSON.stringify(submission.metaSnapshot || {}).slice(0, 2000)}
- Tracking : ${JSON.stringify(submission.trackingSnapshot || {})}

Génère une évaluation pédagogique rigoureuse en JSON avec :
1) score100 (nombre sur 100)
2) officialCorrectionType (corrigé type et analyse détaillée de la stratégie publicitaire et du ROI)
3) strengths (liste de 3 points forts)
4) improvements (liste de 2 axes d'amélioration)
Réponds en français.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score100: { type: Type.NUMBER },
            officialCorrectionType: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['score100', 'officialCorrectionType', 'strengths', 'improvements'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) throw new Error('EMPTY_GEMINI_RESPONSE');
    const parsed = JSON.parse(rawText);

    res.json({
      ...parsed,
      gradedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur notation bilan';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({ error: "La clé API Gemini n'est pas configurée." });
      return;
    }
    res.status(500).json({ error: `Échec de la notation du bilan : ${message}` });
  }
});

// ============================================================================
// Route 7: POST /api/trainer/generate-exercise (AI Exercise Generator)
// ============================================================================

app.post('/api/trainer/generate-exercise', async (req, res) => {
  try {
    const body = req.body || {};
    const promptHint = sanitizeText(body.promptHint, 500);
    const targetBudget = Number(body.targetMonthlyBudgetEur) > 0 ? Number(body.targetMonthlyBudgetEur) : 3500;

    const ai = getGeminiClient();
    const prompt = `Tu es un Formateur Expert en Media Buying et Meta Ads. Génère un cas pratique d'exercice de campagne Méta de A à Z (Testing, Scaling, Retargeting) pour des étudiants.
Contexte / Consigne souhaitée par le formateur : "${promptHint || 'Créer une campagne e-commerce mode avec test de créatives et scaling CBO'}"
Budget mensuel cible : ${targetBudget} EUR.

Retourne en JSON :
1) title (Titre clair de l'exercice)
2) instructions (Instructions détaillées incluant les attentes sur les AdSets, les audiences, les créatives testing/scaling/retargeting, et les règles UTM)
3) requiredPhases (tableau parmi ["Testing", "Scaling", "Retargeting"])
4) targetObjective ("Ventes" | "Prospects" | "Trafic")`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            instructions: { type: Type.STRING },
            requiredPhases: { type: Type.ARRAY, items: { type: Type.STRING } },
            targetObjective: { type: Type.STRING, description: 'Ventes | Prospects | Trafic' },
          },
          required: ['title', 'instructions', 'requiredPhases', 'targetObjective'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) throw new Error('EMPTY_RESPONSE');
    const parsed = JSON.parse(rawText);

    res.json({
      ...parsed,
      targetMonthlyBudgetEur: targetBudget,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur génération exercice';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({ error: "Clé API Gemini non configurée." });
      return;
    }
    res.status(500).json({ error: `Échec génération exercice : ${message}` });
  }
});

// ============================================================================
// Route 8: POST /api/campaign-exercise/grade (AI Grading for Campaign Exercise)
// ============================================================================

app.post('/api/campaign-exercise/grade', async (req, res) => {
  try {
    const body = req.body || {};
    const exercise = body.exercise || {};
    const structure = body.campaignStructure || {};

    const ai = getGeminiClient();
    const prompt = `Tu es un Enseignant Expert en Media Buying Meta Ads. Évalue la campagne construite par un apprenant pour l'exercice : "${exercise.title || 'Exercice Campagne'}"
Consignes du formateur : "${exercise.instructions || ''}"
Budget cible : ${exercise.targetMonthlyBudgetEur || 3500} EUR.

Campagne soumise par l'étudiant :
- Nom : ${structure.campaignName || ''}
- Objectif : ${structure.objective || ''}
- Optimisation (ABO/CBO) : ${structure.budgetOptimization || ''}
- Budget quotidien total : ${structure.totalDailyBudgetEur || 0} EUR
- AdSets (${structure.adSets?.length || 0}) : ${JSON.stringify(structure.adSets || [])}
- Créatives / Ads (${structure.ads?.length || 0}) : ${JSON.stringify(structure.ads || [])}

Évalue rigoureusement en JSON :
1) score100 (note sur 100)
2) officialCorrectionType (corrigé type détaillé comparant la structure de l'étudiant aux consignes, validant l'architecture testing/scaling/retargeting, les audiences et UTMs)
3) strengths (liste de 3 points forts)
4) improvements (liste de 2 axes d'amélioration)
Réponds en français.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score100: { type: Type.NUMBER },
            officialCorrectionType: { type: Type.STRING },
            strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['score100', 'officialCorrectionType', 'strengths', 'improvements'],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) throw new Error('EMPTY_RESPONSE');
    const parsed = JSON.parse(rawText);

    res.json({
      ...parsed,
      gradedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur notation exercice';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({ error: "Clé API Gemini non configurée." });
      return;
    }
    res.status(500).json({ error: `Échec notation exercice : ${message}` });
  }
});

// ============================================================================
// Server Boot (Vite Dev Middleware or Static Dist)
// ============================================================================

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: { server: httpServer },
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        let code = result.code;
        if (disableHmr) {
          code = code.replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled */'
          );
        } else {
          code = code
            .replace(
              'console.error(`[vite] failed to connect to websocket.',
              'console.debug(`[vite] failed to connect to websocket.'
            )
            .replace(
              /console\.error\(`\[vite\] failed to connect to websocket \(\$\{e\}\)\. `\);\s*throw e;/,
              'console.debug(`[vite] websocket unavailable (${e}).`);\n\t\t\t\treturn;'
            )
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              'Promise.resolve(transport.connect(createHMRHandler(handleMessage))).catch(() => {});'
            );
        }
        res
          .status(200)
          .set({
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-cache',
          })
          .send(code);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AdLab & Analytics Simulator server listening on http://localhost:${PORT}`);
  });
}

startServer();
