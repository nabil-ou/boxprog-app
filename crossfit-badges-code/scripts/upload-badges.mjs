#!/usr/bin/env node
/**
 * Envoie les fichiers des badges dans le bucket public « badges » de Supabase Storage.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SECRET_KEY=sb_secret_... \
 *   node scripts/upload-badges.mjs ~/Downloads/badges-supabase
 *
 * - Crée le bucket s'il n'existe pas (public, lecture seule pour l'app).
 * - Ré-exécutable sans risque : les fichiers existants sont remplacés (upsert).
 * - La clé secrète (ou l'ancienne clé service_role) ne sert qu'à ce script :
 *   ne la mets jamais dans l'app ni dans une variable EXPO_PUBLIC_*.
 */
import { createClient } from '@supabase/supabase-js';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const BUCKET = 'badges';
const url = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
const dir = path.resolve(process.argv[2] ?? 'badges-supabase');

if (!url || !key) {
  console.error('Il manque SUPABASE_URL et/ou SUPABASE_SECRET_KEY (Dashboard → Project Settings → API Keys).');
  process.exit(1);
}

const TYPES = { '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function ensureBucket() {
  const options = { public: true, fileSizeLimit: '5MB', allowedMimeTypes: Object.values(TYPES) };
  const { data, error } = await supabase.storage.getBucket(BUCKET);
  if (error || !data) {
    const { error: e } = await supabase.storage.createBucket(BUCKET, options);
    if (e) throw new Error(`Création du bucket impossible : ${e.message}`);
    console.log(`Bucket « ${BUCKET} » créé (public).`);
  } else if (!data.public) {
    const { error: e } = await supabase.storage.updateBucket(BUCKET, options);
    if (e) throw new Error(`Mise à jour du bucket impossible : ${e.message}`);
    console.log(`Bucket « ${BUCKET} » rendu public.`);
  }
}

async function main() {
  const files = (await readdir(dir)).filter(f => TYPES[path.extname(f)]);
  if (!files.length) throw new Error(`Aucun fichier de badge dans ${dir}`);
  await ensureBucket();

  let done = 0, failed = [];
  const queue = [...files];
  const worker = async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const body = await readFile(path.join(dir, f));
      const { error } = await supabase.storage.from(BUCKET).upload(f, body, {
        contentType: TYPES[path.extname(f)],
        cacheControl: '31536000', // 1 an : les URL changent via ?v= (BADGES_ASSETS_VERSION)
        upsert: true,
      });
      if (error) failed.push(`${f} : ${error.message}`);
      done++;
      if (done % 25 === 0 || done === files.length) process.stdout.write(`\r${done}/${files.length} fichiers`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  console.log('');
  if (failed.length) {
    console.error(`${failed.length} échec(s) :\n` + failed.slice(0, 10).join('\n'));
    process.exit(1);
  }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl('badges.json');
  console.log(`Terminé. Vérifie : ${data.publicUrl}`);
}

main().catch(e => { console.error(e.message ?? e); process.exit(1); });
