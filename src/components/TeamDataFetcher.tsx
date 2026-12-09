import React, { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  FileJson,
  HelpCircle,
  Loader2,
  Terminal,
  Upload,
} from 'lucide-react';
import type { LanguageCode } from '../types/research';

interface FirebaseExportResponse {
  exists: boolean;
  updatedAt?: string;
  sizeBytes?: number;
  data?: {
    exportedAt?: string;
    projectId?: string;
    databaseId?: string;
    collectionCount?: number;
    totalDocuments?: number;
    collections?: Record<
      string,
      Array<{
        id: string;
        path?: string;
        data?: Record<string, unknown>;
        subcollections?: Record<string, unknown[]>;
      }>
    >;
  };
  error?: string;
}

interface TeamDataFetcherProps {
  language?: LanguageCode;
}

const DEFAULT_PROJECT_ID = 'gen-lang-client-0702758300';
const CMD_AUTH = 'gcloud auth application-default login';
const CMD_EXPORT = `node exports/fetch-firebase.js ${DEFAULT_PROJECT_ID}`;

export const TeamDataFetcher: React.FC<TeamDataFetcherProps> = ({ language = 'fr' }) => {
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState<FirebaseExportResponse['data'] | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [missingBackupNotice, setMissingBackupNotice] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'auth' | 'export' | null>(null);

  const applyLoadedPayload = (data: FirebaseExportResponse['data'] | undefined) => {
    if (!data) return;
    setPayload(data);
    const colNames = Object.keys(data.collections ?? {});
    setSelectedCollection(colNames[0] ?? '');
    setMissingBackupNotice(false);
    setErrorMessage(null);
  };

  const handleLoadTeamData = async () => {
    setLoading(true);
    setErrorMessage(null);
    setMissingBackupNotice(false);
    try {
      const res = await fetch('/api/export/firebase');
      const json = (await res.json().catch(() => ({}))) as FirebaseExportResponse;
      if (res.status === 404) {
        setPayload(null);
        setMissingBackupNotice(true);
        setShowInstructions(true);
        return;
      }
      if (!res.ok || !json.data) {
        setErrorMessage(
          json.error || `Impossible de charger les données Firebase (HTTP ${res.status}).`
        );
        setPayload(null);
        return;
      }

      applyLoadedPayload(json.data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erreur réseau');
    } finally {
      setLoading(false);
    }
  };

  const handleLocalJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FirebaseExportResponse['data'];
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Fichier JSON invalide.');
      }
      applyLoadedPayload(parsed);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Impossible de lire ce fichier JSON.'
      );
    }
  };

  const handleCopyCommand = async (key: 'auth' | 'export', cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be restricted in some iframes
    }
  };

  const handleDownloadJson = () => {
    if (!payload) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'firebase-backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const collections = payload?.collections ?? {};
  const collectionNames = Object.keys(collections);
  const activeDocs = selectedCollection ? collections[selectedCollection] ?? [] : [];

  const title =
    language === 'zh'
      ? '读取 Firebase 团队备份数据'
      : language === 'en'
      ? 'Team Firebase Data Backup Viewer'
      : 'Données de l’équipe (Firebase Firestore)';

  const sub =
    language === 'zh'
      ? '加载 exports/firebase-backup.json 中的团队 Firestore 文档，或直接导入本地导出的 JSON 备份。'
      : language === 'en'
      ? 'Load your team’s Firestore backup from exports/firebase-backup.json or import a local backup JSON.'
      : 'Chargez la sauvegarde Firestore de votre équipe (exports/firebase-backup.json) ou importez le fichier JSON généré.';

  return (
    <section className="bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-stone-950 flex items-center gap-2">
            <Database className="w-5 h-5 text-orange-700" />
            <span>{title}</span>
          </h2>
          <p className="text-xs text-stone-700 mt-0.5">{sub}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleLoadTeamData()}
            className="px-4 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 disabled:opacity-60 inline-flex items-center gap-2"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin text-orange-400" />
            ) : (
              <Database className="w-4 h-4 text-orange-400" />
            )}
            <span>Charger les données équipe</span>
          </button>

          <label className="cursor-pointer px-3.5 py-2 text-xs font-bold bg-[#e6dad1] border border-stone-500 text-stone-900 rounded-lg hover:bg-orange-200 inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-orange-700" />
            <span>Importer firebase-backup.json</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleLocalJsonImport(e)}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowInstructions((v) => !v)}
            className="px-3 py-2 text-xs font-bold bg-[#e6dad1] border border-stone-500 text-stone-900 rounded-lg hover:bg-orange-200 inline-flex items-center gap-1.5"
          >
            <HelpCircle className="w-3.5 h-3.5 text-orange-700" />
            <span>{showInstructions ? 'Masquer le guide' : 'Comment générer la sauvegarde ?'}</span>
          </button>

          {payload && (
            <button
              type="button"
              onClick={handleDownloadJson}
              className="px-4 py-2 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Télécharger JSON</span>
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="p-3 rounded-lg bg-red-200 border border-red-600 text-xs font-bold text-red-950">
          {errorMessage}
        </div>
      )}

      {(showInstructions || missingBackupNotice) && (
        <div className="p-4 rounded-xl bg-amber-100/90 border-2 border-orange-500 text-xs text-stone-950 space-y-3">
          <div className="flex items-start gap-2">
            <FileJson className="w-4 h-4 text-orange-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-stone-950">
                {missingBackupNotice
                  ? 'Le fichier de sauvegarde exports/firebase-backup.json n’a pas encore été généré.'
                  : 'Guide de génération du fichier de sauvegarde Firebase (Terminal)'}
              </div>
              <p className="text-stone-700 mt-0.5">
                Exécutez ces 2 commandes dans votre terminal à la racine du projet, puis cliquez sur{' '}
                <strong>« Charger les données équipe »</strong> (ou importez directement le fichier{' '}
                <code className="px-1 py-0.5 rounded bg-stone-800 text-orange-200">
                  exports/firebase-backup.json
                </code>{' '}
                avec le bouton ci-dessus) :
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 bg-stone-800 text-orange-200 px-3 py-2 rounded-lg font-mono text-[11px]">
              <div className="flex items-center gap-2 overflow-x-auto">
                <Terminal className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>1. {CMD_AUTH}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCommand('auth', CMD_AUTH)}
                className="px-2 py-1 rounded bg-stone-700 hover:bg-stone-600 text-orange-200 inline-flex items-center gap-1 shrink-0"
              >
                {copiedKey === 'auth' ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedKey === 'auth' ? 'Copié' : 'Copier'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 bg-stone-800 text-orange-200 px-3 py-2 rounded-lg font-mono text-[11px]">
              <div className="flex items-center gap-2 overflow-x-auto">
                <Terminal className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>2. {CMD_EXPORT}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCommand('export', CMD_EXPORT)}
                className="px-2 py-1 rounded bg-stone-700 hover:bg-stone-600 text-orange-200 inline-flex items-center gap-1 shrink-0"
              >
                {copiedKey === 'export' ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedKey === 'export' ? 'Copié' : 'Copier'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {payload && (
        <div className="space-y-4 pt-2 border-t border-stone-400">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {payload.projectId && (
              <span className="px-2.5 py-1 rounded bg-stone-800 text-orange-200 font-bold">
                Projet : {payload.projectId}
              </span>
            )}
            {payload.databaseId && (
              <span className="px-2.5 py-1 rounded bg-[#e6dad1] border border-stone-400 font-mono text-stone-900">
                DB : {payload.databaseId}
              </span>
            )}
            <span className="px-2.5 py-1 rounded bg-emerald-200 border border-emerald-600 font-bold text-emerald-950">
              {payload.totalDocuments ?? activeDocs.length} document(s) · {collectionNames.length}{' '}
              collection(s)
            </span>
            {payload.exportedAt && (
              <span className="text-[11px] text-stone-700">
                Exporté le {new Date(payload.exportedAt).toLocaleString()}
              </span>
            )}
          </div>

          {collectionNames.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-2">
                {collectionNames.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setSelectedCollection(col)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg border ${
                      selectedCollection === col
                        ? 'bg-orange-600 text-white border-orange-700'
                        : 'bg-[#e6dad1] text-stone-900 border-stone-400 hover:bg-orange-200'
                    }`}
                  >
                    {col} ({collections[col]?.length ?? 0})
                  </button>
                ))}
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                {activeDocs.map((docItem) => {
                  const subCols = docItem.subcollections
                    ? Object.entries(docItem.subcollections)
                    : [];
                  return (
                    <div
                      key={docItem.id}
                      className="p-3 rounded-lg bg-[#e6dad1] border border-stone-400 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold font-mono text-stone-950">
                          {docItem.path || docItem.id}
                        </span>
                        {subCols.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {subCols.map(([subName, subDocs]) => (
                              <span
                                key={subName}
                                className="px-2 py-0.5 rounded bg-orange-200 border border-orange-400 text-[10px] font-bold text-stone-900"
                              >
                                {subName}: {Array.isArray(subDocs) ? subDocs.length : 0}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <pre className="p-2.5 rounded bg-stone-900 text-orange-100 font-mono text-[11px] overflow-x-auto max-h-48">
                        {JSON.stringify(docItem.data ?? docItem, null, 2)}
                      </pre>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <pre className="p-3 rounded-lg bg-stone-900 text-orange-100 font-mono text-xs overflow-x-auto max-h-80">
              {JSON.stringify(payload, null, 2)}
            </pre>
          )}
        </div>
      )}
    </section>
  );
};
