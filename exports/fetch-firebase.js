import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, GeoPoint, DocumentReference } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.resolve(ROOT_DIR, 'exports', 'firebase-backup.json');
const CONFIG_PATH = path.resolve(ROOT_DIR, 'firebase-applet-config.json');

function readAppletConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

function getArgValue(flagName) {
  const prefix = `--${flagName}=`;
  const hit = process.argv.find((arg) => arg.startsWith(prefix));
  if (hit) return hit.slice(prefix.length).trim();
  const idx = process.argv.indexOf(`--${flagName}`);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1].trim();
  return '';
}

function serializeValue(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value instanceof GeoPoint) {
    return { latitude: value.latitude, longitude: value.longitude };
  }
  if (value instanceof DocumentReference) {
    return value.path;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeValue(item));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = serializeValue(v);
    }
    return out;
  }
  return value;
}

async function exportCollectionRecursive(collectionRef, depth = 0) {
  const MAX_DEPTH = 4;
  const DOC_LIMIT = 1000;
  const snapshot = await collectionRef.limit(DOC_LIMIT).get();
  const docs = [];

  for (const docSnap of snapshot.docs) {
    const entry = {
      id: docSnap.id,
      path: docSnap.ref.path,
      data: serializeValue(docSnap.data()),
    };

    if (depth < MAX_DEPTH) {
      const subCols = await docSnap.ref.listCollections();
      if (subCols.length > 0) {
        entry.subcollections = {};
        for (const subCol of subCols) {
          entry.subcollections[subCol.id] = await exportCollectionRecursive(subCol, depth + 1);
        }
      }
    }

    docs.push(entry);
  }

  return docs;
}

async function main() {
  const appletConfig = readAppletConfig();
  const positionalProject = process.argv.slice(2).find((a) => !a.startsWith('-')) || '';
  const projectId =
    getArgValue('project') ||
    positionalProject ||
    process.env.FIREBASE_PROJECT_ID ||
    appletConfig.projectId ||
    '';

  const databaseId =
    getArgValue('database') ||
    process.env.FIRESTORE_DATABASE_ID ||
    appletConfig.firestoreDatabaseId ||
    '(default)';

  if (!projectId || projectId.startsWith('remixed-')) {
    console.error(
      'Erreur: Aucun Project ID Firebase valide fourni.\n' +
        'Usage: node exports/fetch-firebase.js <FIREBASE_PROJECT_ID> [--database=<DATABASE_ID>]'
    );
    process.exit(1);
  }

  // Uses Application Default Credentials (gcloud auth application-default login or GOOGLE_APPLICATION_CREDENTIALS)
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  const db =
    databaseId && databaseId !== '(default)'
      ? getFirestore(app, databaseId)
      : getFirestore(app);

  console.log(`Connexion à Firestore — Projet: ${projectId} | Base: ${databaseId || '(default)'}`);

  const rootCollections = await db.listCollections();
  const collections = {};
  let totalDocuments = 0;

  const countDocs = (docs) => {
    let n = docs.length;
    for (const d of docs) {
      if (d.subcollections) {
        for (const subDocs of Object.values(d.subcollections)) {
          n += countDocs(subDocs);
        }
      }
    }
    return n;
  };

  for (const colRef of rootCollections) {
    console.log(`Lecture de la collection "${colRef.id}"...`);
    const docs = await exportCollectionRecursive(colRef, 0);
    collections[colRef.id] = docs;
    totalDocuments += countDocs(docs);
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    projectId,
    databaseId: databaseId || '(default)',
    collectionCount: Object.keys(collections).length,
    totalDocuments,
    collections,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(
    `Export terminé : ${totalDocuments} document(s) dans ${Object.keys(collections).length} collection(s) -> ${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error('Échec export Firebase :', err?.message || err);
  console.error(
    '\nVérifiez :\n' +
      '1. Vos identifiants Google Cloud locaux (`gcloud auth application-default login` ou variable `GOOGLE_APPLICATION_CREDENTIALS`).\n' +
      '2. Que le compte dispose du rôle IAM `roles/datastore.viewer` sur le projet Firebase cible.'
  );
  process.exit(1);
});
