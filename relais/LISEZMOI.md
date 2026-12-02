# Relais photo IA – Mon Coach (désactivé tant qu'il n'est pas configuré)

Sert à analyser une photo de repas ou d'étiquette. La photo est transmise à l'API Claude puis oubliée : rien n'est stocké.

1. Crée une clé API sur console.anthropic.com (paiement à l'usage, ≈ 0,5 à 1 centime par photo).
2. Sur dash.cloudflare.com → Workers → Créer → colle `worker.js`.
3. Variables : `ANTHROPIC_API_KEY` (secret), `ALLOW_ORIGIN` = `https://kevinhhhhhh932.github.io`, `MAX_PER_DAY` = `20`.
4. (Facultatif, pour le quota) crée un espace KV et lie-le sous le nom `QUOTA`.
5. Donne l'adresse du worker à Claude : il l'active dans l'appli (le bouton « Photographier mon repas » apparaît).
