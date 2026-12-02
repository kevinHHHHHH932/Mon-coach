// Mon Coach – relais d'analyse photo (repas + étiquettes) pour Cloudflare Workers.
// La photo est transmise à l'API Claude d'Anthropic puis oubliée : rien n'est stocké, rien n'est journalisé.
// Variables à définir dans Cloudflare (Settings → Variables) :
//   ANTHROPIC_API_KEY (secret)  · ALLOW_ORIGIN = https://kevinhhhhhh932.github.io
//   MAX_PER_DAY = 20 (facultatif, nécessite un espace KV lié sous le nom QUOTA) · MODEL (facultatif)
const MEAL = `Tu analyses la photo d'un repas pour une appli de suivi nutritionnel française.
Réponds UNIQUEMENT avec un JSON valide, sans texte autour :
{"items":[{"name":"nom simple en français (ex : riz blanc cuit)","grams":nombre,"kcal":nombre,"protein":nombre,"carbs":nombre,"fat":nombre,"confidence":"haute|moyenne|faible"}],"note":"une phrase courte sur ce qui est incertain (huile, sauce cachée, taille de la portion)"}
Règles : un objet par aliment visible ; poids CUIT tel que servi ; valeurs pour la quantité estimée (pas pour 100 g), cohérentes avec les tables CIQUAL ; n'invente pas d'aliment caché ; si ce n'est pas un repas, renvoie {"items":[],"note":"Pas de repas reconnu"}.`;
const LABEL = `Tu lis une étiquette nutritionnelle française photographiée.
Réponds UNIQUEMENT avec un JSON valide : {"n":nom du produit ou null,"b":marque ou null,"u":"g" ou "ml","k":kcal pour 100,"p":protéines,"g":glucides,"su":dont sucres,"l":lipides,"sat":dont acides gras saturés,"fib":fibres,"sel":sel,"ing":liste des ingrédients ou null}
Toutes les valeurs sont pour 100 g ou 100 ml, en nombres (point décimal). Si une valeur n'est pas lisible ou absente : null. N'invente rien.`;
function cors(env) { return { 'Access-Control-Allow-Origin': env.ALLOW_ORIGIN || '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' }; }
function out(env, status, obj) { return new Response(JSON.stringify(obj), { status, headers: { ...cors(env), 'Content-Type': 'application/json' } }); }
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
    if (req.method !== 'POST') return out(env, 405, { error: 'POST uniquement' });
    const origin = req.headers.get('Origin') || '';
    if (env.ALLOW_ORIGIN && origin !== env.ALLOW_ORIGIN) return out(env, 403, { error: 'origine refusée' });
    let body; try { body = await req.json(); } catch (e) { return out(env, 400, { error: 'JSON invalide' }); }
    const m = /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(body.image || '');
    if (!m || m[3].length > 3_000_000) return out(env, 400, { error: 'image absente ou trop lourde' });
    const who = String(body.who || 'anonyme').slice(0, 40);
    if (env.QUOTA) { const k = new Date().toISOString().slice(0, 10) + ':' + who, n = +(await env.QUOTA.get(k) || 0);
      if (n >= (+env.MAX_PER_DAY || 20)) return out(env, 429, { error: 'quota du jour atteint' }); await env.QUOTA.put(k, String(n + 1), { expirationTtl: 172800 }); }
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: env.MODEL || 'claude-sonnet-5-5', max_tokens: 900, system: body.kind === 'label' ? LABEL : MEAL,
        messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: m[1], data: m[3] } }, { type: 'text', text: body.kind === 'label' ? 'Lis cette étiquette.' : 'Analyse ce repas.' }] }] }) });
    if (!r.ok) return out(env, 502, { error: 'service d\'analyse indisponible' });
    const j = await r.json(), t = (j.content || []).map(c => c.text || '').join('');
    try { const s = t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1); return out(env, 200, JSON.parse(s)); } catch (e) { return out(env, 502, { error: 'réponse illisible' }); }
  }
};
