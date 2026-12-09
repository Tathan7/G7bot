import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  MessageSquareQuote,
  Presentation,
  Sparkles,
} from 'lucide-react';
import type {
  LanguageCode,
  MemberDataMap,
  ProjectDecisions,
  ProjectTask,
  StudioConfig,
  WorkspaceApiResponse,
} from '../types/research';
import { TRANSLATIONS } from '../i18n/translations';
import {
  buildFullPaperChapters,
  computeStudioSnapshot,
  downloadPaperAsWordDoc,
  downloadPresentationPptx,
  triggerDownloadMasterCsv,
} from '../utils/documentEngine';
import type { StoredCustomUploadedData } from '../utils/customUploadedDataStorage';
import { mergeCustomUploadedDataIntoWorkspace } from '../utils/customPptxDataAdapter';
import { LazyResearchAssetsPanel } from './shared/LazyResearchAssetsPanel';

interface PaperDefenseViewProps {
  language: LanguageCode;
  data: WorkspaceApiResponse | null;
  decisions: ProjectDecisions;
  manualGoldOverrides: Record<number, number | null>;
  tasks: ProjectTask[];
  studioConfig: StudioConfig;
  memberData: MemberDataMap;
  customUploadedData?: StoredCustomUploadedData | null;
  onUpdateStudioConfig: (patch: Partial<StudioConfig>) => void;
  onOpenAssistant: (prompt?: string) => void;
  onRetryData?: () => void;
}

const SLIDE_PREVIEW_LIST = [
  'Slide 1 · Couverture Shandong University & Équipe (OnO, Luca, Ethan, Mia)',
  'Slide 2 · Question de recherche & Canaux (Ressources vs Risque mondial)',
  'Slide 3 · Audit des données (Parties 1–4, aucune valeur inventée)',
  'Slide 4 · Méthodologie ARDL(1,1), ADF/PP, Toda-Yamamoto & Kripfganz (2020)',
  'Slide 5 · Graphiques PowerPoint natifs : Prix de l’Or & Corrélations G7',
  'Slide 6 · Tableau quantitatif complet des 7 pays G7 (Granger, Bounds, CUSUM)',
  'Slide 7 · Comparaison Core (US/CA/UK/JP) vs Zone Euro (DE/FR/IT)',
  'Slide 8 · Canal Sectoriel (Luca · Mines vs Usines Canada/USA/Japon)',
  'Slide 9 · Canal M&A & Audit Drive (Ethan · Allemagne 2008–2022)',
  'Slide 10 · Conclusion honnête (« helps predict ») & Points forts Oral',
];

const JURY_QA = [
  {
    q: 'Pourquoi ne pas faire un seul grand modèle pour tout le G7 (panel) ?',
    a: 'Parce que chaque pays réagit différemment (ex. Canada minier vs Allemagne industrielle) et la disponibilité sectorielle varie. Faire 7 petits modèles séparés respecte ces différences.',
  },
  {
    q: '19 ans, ce n’est pas un peu court pour conclure ?',
    a: 'Si, c’est pourquoi nos modèles restent très simples (ARDL(1,1) avec un seul contrôle), que nous vérifions les seuils petits échantillons de Kripfganz & Schneider (2020), et que nous n’interprétons le long terme que si le Bounds Test est vraiment clair.',
  },
  {
    q: 'Pourquoi dites-vous « aide à prédire » au lieu de « prouve que l’Or cause l’IDE » ?',
    a: 'Parce que beaucoup d’autres facteurs économiques bougent en même temps. Comme le prix de l’Or est mondial, un seul pays ne peut pas le faire bouger (vérifié par Toda–Yamamoto), donc on mesure proprement la prédictibilité temporelle.',
  },
  {
    q: 'Pourquoi la Banque mondiale en série principale plutôt que l’OCDE ?',
    a: 'Le fichier OCDE commence en 2013 (13 ans seulement), trop court pour l’ARDL. La Banque mondiale couvre les 19 années 2007–2025 sans trou, et nous gardons l’OCDE en comparaison sans jamais recoller les deux.',
  },
];

export const PaperDefenseView: React.FC<PaperDefenseViewProps> = ({
  language,
  data,
  decisions,
  manualGoldOverrides,
  tasks,
  studioConfig,
  memberData,
  customUploadedData = null,
  onUpdateStudioConfig,
  onOpenAssistant,
  onRetryData,
}) => {
  const t = TRANSLATIONS[language];
  const [checkedChapters, setCheckedChapters] = useState<Record<string, boolean>>({});
  const [copiedPaper, setCopiedPaper] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const mergedCustom = useMemo(
    () => mergeCustomUploadedDataIntoWorkspace(data, customUploadedData),
    [data, customUploadedData]
  );
  const effectiveData = mergedCustom.effectiveData ?? data;
  const customInfo = mergedCustom.info;

  const snapshot = useMemo(
    () =>
      computeStudioSnapshot(
        effectiveData,
        decisions,
        manualGoldOverrides,
        tasks,
        studioConfig,
        memberData
      ),
    [effectiveData, decisions, manualGoldOverrides, tasks, studioConfig, memberData]
  );

  const chapters = useMemo(
    () =>
      buildFullPaperChapters(
        effectiveData,
        decisions,
        manualGoldOverrides,
        studioConfig,
        snapshot,
        memberData,
        language
      ),
    [effectiveData, decisions, manualGoldOverrides, studioConfig, snapshot, memberData, language]
  );

  const slidePreviewItems = useMemo(() => {
    if (!customInfo) return SLIDE_PREVIEW_LIST;
    const customSlides: string[] = [
      `Slide 2 · Données Importées (${customInfo.fileName} · ${customInfo.rowCount} lignes, onglet "${customInfo.sheetName}")`,
      ...(customInfo.chartSeries.length > 0
        ? [`Slide 3 · Graphiques générés depuis votre fichier (${customInfo.chartSeries.map((s) => s.name).join(', ')})`]
        : []),
    ];
    return [SLIDE_PREVIEW_LIST[0], ...customSlides, ...SLIDE_PREVIEW_LIST.slice(1)];
  }, [customInfo]);

  const fullPaperText = useMemo(() => {
    const header = `${studioConfig.paperTitle}\n${studioConfig.subtitle}\n${studioConfig.universityName}\n\n`;
    return (
      header +
      chapters.map((c) => `${c.chapterNum}. ${c.title}\n${c.body}`).join('\n\n')
    );
  }, [chapters, studioConfig]);

  const handleDownloadPptx = async () => {
    setExportingPptx(true);
    try {
      const result = await downloadPresentationPptx(
        effectiveData,
        decisions,
        manualGoldOverrides,
        studioConfig,
        snapshot,
        memberData,
        language,
        customUploadedData
      );
      setStatusMessage(
        result.usedCustomData
          ? `Le PPT a été généré avec vos données importées (${result.rowCount} lignes) — ${result.insertedRowsCount} lignes de données insérées dans le PPT`
          : `Le PPT a été généré avec les données par défaut (${result.insertedRowsCount} lignes de données insérées dans le PPT)`
      );
      setTimeout(() => setStatusMessage(null), 5000);
    } finally {
      setExportingPptx(false);
    }
  };

  const handleDownloadWord = () => {
    downloadPaperAsWordDoc(
      effectiveData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language
    );
    setStatusMessage('Word Paper (.doc) downloaded!');
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleDownloadAll = async () => {
    const result = await downloadPresentationPptx(
      effectiveData,
      decisions,
      manualGoldOverrides,
      studioConfig,
      snapshot,
      memberData,
      language,
      customUploadedData
    );
    handleDownloadWord();
    if (effectiveData) {
      triggerDownloadMasterCsv(effectiveData, decisions, manualGoldOverrides, memberData);
    }
    setStatusMessage(
      result.usedCustomData
        ? `Le PPT a été généré avec vos données importées (${result.rowCount} lignes) + Word (.doc) + CSV !`
        : 'Le PPT (données par défaut) + Word (.doc) + CSV ont été téléchargés !'
    );
    setTimeout(() => setStatusMessage(null), 5000);
  };

  const handleCopyPaper = async () => {
    await navigator.clipboard.writeText(fullPaperText);
    setCopiedPaper(true);
    setTimeout(() => setCopiedPaper(false), 2000);
  };

  return (
    <div className="space-y-6">
      {!data && onRetryData && (
        <div className="p-4 rounded-xl bg-orange-200 border-2 border-orange-500 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-bold text-stone-950">
            {language === 'en'
              ? 'Live World Bank / Gold series could not be loaded yet. Exports will run with available local metadata.'
              : language === 'zh'
              ? '实时世界银行/黄金数据尚未加载，当前仅使用本地元数据。'
              : 'Les séries World Bank / Or ne sont pas encore chargées. Vous pouvez recharger pour obtenir les chiffres complets.'}
          </span>
          <button
            type="button"
            onClick={onRetryData}
            className="px-3 py-1.5 font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700"
          >
            {language === 'en' ? 'Reload data' : language === 'zh' ? '重新加载' : 'Recharger'}
          </button>
        </div>
      )}
      {/* Main Auto-Production Engine Banner */}
      <section className="bg-orange-200 border-2 border-orange-500 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-orange-400 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-stone-800 text-orange-200 px-2.5 py-1 rounded-md mb-2">
              <Sparkles className="w-3.5 h-3.5 text-orange-400" />
              <span>
                Moteur Automatique · Puzzle à {snapshot.overallPct}% ({snapshot.allQuestsComplete ? 'Toutes les quêtes terminées !' : 'Génération disponible en direct'})
              </span>
            </div>
            <h1 className="text-lg font-bold text-stone-950 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-orange-700" />
              <span>{t.defense.title}</span>
            </h1>
            <p className="text-xs text-stone-800 mt-1">{t.defense.sub}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingPptx}
              onClick={() => void handleDownloadPptx()}
              className="px-4 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 disabled:opacity-60 flex items-center gap-1.5"
            >
              <Presentation className="w-4 h-4" />
              <span>{exportingPptx ? '...' : t.defense.btnPptx}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWord}
              className="px-4 py-2.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
            >
              <FileText className="w-4 h-4 text-orange-400" />
              <span>{t.defense.btnWord}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadAll()}
              className="px-4 py-2.5 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>{t.defense.btnAll}</span>
            </button>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-[#f2e4d8] border border-stone-400 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-stone-900">
            {customInfo
              ? `Source PPT active : ${customInfo.fileName} (${customInfo.rowCount} lignes · onglet "${customInfo.sheetName}")`
              : 'Source PPT active : Données par défaut (importez un CSV/Excel dans « Import & Mes Données » pour personnaliser le PPT)'}
          </span>
          <span className="px-2.5 py-0.5 rounded bg-emerald-200 border border-emerald-600 text-emerald-950 font-bold">
            {customInfo
              ? `${customInfo.rowCount} lignes de données prêtes pour le PPT`
              : `${(effectiveData?.years.length ?? 0) * (effectiveData?.countries.length ?? 7)} lignes par défaut`}
          </span>
        </div>

        {statusMessage && (
          <div className="p-3 rounded-lg bg-emerald-200 border border-emerald-600 text-xs font-bold text-emerald-950">
            {statusMessage}
          </div>
        )}

        {/* Editable Title / Oral Notes / Export Language */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4">
          <div>
            <label className="block text-[11px] font-bold text-stone-900 mb-1">
              Paper & PPT Title
            </label>
            <input
              type="text"
              value={studioConfig.paperTitle}
              onChange={(e) => onUpdateStudioConfig({ paperTitle: e.target.value })}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950 font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-900 mb-1">
              University & Team
            </label>
            <input
              type="text"
              value={studioConfig.universityName}
              onChange={(e) => onUpdateStudioConfig({ universityName: e.target.value })}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950 font-semibold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-900 mb-1">
              Oral Defense Note
            </label>
            <input
              type="text"
              value={studioConfig.customOralNote}
              onChange={(e) => onUpdateStudioConfig({ customOralNote: e.target.value })}
              placeholder="..."
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-stone-900 mb-1">
              {t.defense.exportLangLabel}
            </label>
            <select
              value={studioConfig.exportLanguage ?? 'en'}
              onChange={(e) =>
                onUpdateStudioConfig({ exportLanguage: e.target.value as 'en' | 'app' })
              }
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950 font-bold"
            >
              <option value="en">{t.defense.exportLangEn}</option>
              <option value="app">{t.defense.exportLangApp}</option>
            </select>
          </div>
        </div>
      </section>

      {/* Slide Plan Preview + Full Paper Chapters */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-stone-400 pb-3">
            <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
              <Presentation className="w-4 h-4 text-orange-700" />
              <span>{t.defense.slidesPlanTitle}</span>
            </h2>
            <button
              type="button"
              onClick={() =>
                onOpenAssistant(
                  'Adapte la note orale du PowerPoint et aide-moi à répéter un discours fluide de 5 minutes pour Shandong University.'
                )
              }
              className="px-2.5 py-1 text-[11px] font-bold bg-stone-800 text-orange-200 rounded-md hover:bg-stone-700 flex items-center gap-1"
            >
              <Bot className="w-3.5 h-3.5 text-orange-400" />
              <span>Coach Bot</span>
            </button>
          </div>
          <ol className="space-y-2 text-xs">
            {slidePreviewItems.map((slide) => (
              <li
                key={slide}
                className="p-2.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-stone-900 font-medium"
              >
                {slide}
              </li>
            ))}
          </ol>
          {effectiveData && (
            <button
              type="button"
              onClick={() => triggerDownloadMasterCsv(effectiveData, decisions, manualGoldOverrides, memberData)}
              className="w-full px-3.5 py-2 text-xs font-bold bg-orange-200 border border-orange-500 text-stone-950 rounded-lg hover:bg-orange-300 flex items-center justify-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4 text-orange-800" />
              <span>{t.datalab.downloadMaster}</span>
            </button>
          )}
        </section>

        <section className="lg:col-span-7 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-400 pb-3">
            <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-orange-700" />
              <span>{t.defense.paperFullTitle}</span>
            </h2>
            <button
              type="button"
              onClick={handleCopyPaper}
              className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
            >
              {copiedPaper ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPaper ? t.defense.copiedPaper : t.defense.copyPaper}</span>
            </button>
          </div>

          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {chapters.map((ch) => (
              <div
                key={ch.chapterNum}
                className="p-4 rounded-xl bg-[#e6dad1] border border-stone-400 space-y-1.5"
              >
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-bold text-orange-900">
                    {ch.chapterNum} · {ch.title}
                  </span>
                  <input
                    type="checkbox"
                    checked={!!checkedChapters[ch.chapterNum]}
                    onChange={(e) =>
                      setCheckedChapters((prev) => ({
                        ...prev,
                        [ch.chapterNum]: e.target.checked,
                      }))
                    }
                    className="rounded border-orange-600 accent-orange-600"
                  />
                </label>
                <p className="text-xs text-stone-900 whitespace-pre-line leading-relaxed">
                  {ch.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Jury Q&A */}
      <section className="bg-orange-200/70 border-2 border-orange-500 rounded-xl p-5">
        <h2 className="text-sm font-bold text-stone-950 border-b border-orange-400 pb-3 flex items-center gap-2">
          <MessageSquareQuote className="w-4 h-4 text-orange-800" />
          <span>{t.defense.juryTitle}</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
          {JURY_QA.map((qa) => (
            <div key={qa.q} className="p-3.5 rounded-xl bg-[#f2e4d8] border border-stone-400">
              <div className="text-xs font-bold text-stone-950">{qa.q}</div>
              <p className="text-xs text-stone-800 mt-1.5 leading-relaxed">{qa.a}</p>
            </div>
          ))}
        </div>
      </section>

      <LazyResearchAssetsPanel language={language} />
    </div>
  );
};
