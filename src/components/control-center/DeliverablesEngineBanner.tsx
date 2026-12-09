import React, { useState } from 'react';
import { Download, FileText, Presentation, Puzzle } from 'lucide-react';
import type {
  LanguageCode,
  MemberDataMap,
  ProjectDecisions,
  StudioConfig,
  WorkspaceApiResponse,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import {
  downloadPaperAsWordDoc,
  downloadPresentationPptx,
  triggerDownloadMasterCsv,
  type StudioSnapshot,
} from '../../utils/documentEngine';
import type { StoredCustomUploadedData } from '../../utils/customUploadedDataStorage';

interface DeliverablesEngineBannerProps {
  language: LanguageCode;
  doneCount: number;
  totalTasks: number;
  snapshot: StudioSnapshot;
  workspaceData: WorkspaceApiResponse | null;
  decisions: ProjectDecisions;
  manualGoldOverrides: Record<number, number | null>;
  studioConfig: StudioConfig;
  memberData: MemberDataMap;
  customUploadedData?: StoredCustomUploadedData | null;
}

export const DeliverablesEngineBanner: React.FC<DeliverablesEngineBannerProps> = React.memo(
  ({
    language,
    doneCount,
    totalTasks,
    snapshot,
    workspaceData,
    decisions,
    manualGoldOverrides,
    studioConfig,
    memberData,
    customUploadedData,
  }) => {
    const t = TRANSLATIONS[language];
    const [exportMsg, setExportMsg] = useState<string | null>(null);

    const handleOneClickPptx = async () => {
      const result = await downloadPresentationPptx(
        workspaceData,
        decisions,
        manualGoldOverrides,
        studioConfig,
        snapshot,
        memberData,
        language,
        customUploadedData
      );
      setExportMsg(
        result.usedCustomData
          ? `Le PPT a été généré avec vos données importées (${result.rowCount} lignes) — ${result.insertedRowsCount} lignes de données insérées dans le PPT`
          : `Le PPT a été généré avec les données par défaut (${result.insertedRowsCount} lignes de données insérées dans le PPT)`
      );
      setTimeout(() => setExportMsg(null), 4000);
    };

    const handleOneClickPaper = () => {
      downloadPaperAsWordDoc(
        workspaceData,
        decisions,
        manualGoldOverrides,
        studioConfig,
        snapshot,
        memberData,
        language
      );
      setExportMsg('Word Paper (.doc) downloaded!');
      setTimeout(() => setExportMsg(null), 3000);
    };

    const handleOneClickBundle = async () => {
      const result = await downloadPresentationPptx(
        workspaceData,
        decisions,
        manualGoldOverrides,
        studioConfig,
        snapshot,
        memberData,
        language,
        customUploadedData
      );
      downloadPaperAsWordDoc(
        workspaceData,
        decisions,
        manualGoldOverrides,
        studioConfig,
        snapshot,
        memberData,
        language
      );
      if (workspaceData) {
        triggerDownloadMasterCsv(workspaceData, decisions, manualGoldOverrides, memberData);
      }
      setExportMsg(
        result.usedCustomData
          ? `Le PPT a été généré avec vos données importées (${result.rowCount} lignes) + Word (.doc) + CSV !`
          : 'Le PPT (données par défaut) + Word (.doc) + CSV ont été téléchargés !'
      );
      setTimeout(() => setExportMsg(null), 4000);
    };

    return (
      <section className="bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold bg-orange-200 border border-orange-500 text-stone-950 px-3 py-1 rounded-md">
              <Puzzle className="w-4 h-4 text-orange-700" />
              <span>
                {doneCount} / {totalTasks} {t.home.questsLocked} · {snapshot.overallPct}%
              </span>
            </div>
            <h2 className="text-lg font-bold text-stone-950">{t.home.heroTitle}</h2>
            <p className="text-xs text-stone-800 max-w-3xl leading-relaxed">{t.home.heroDesc}</p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-1.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOneClickPptx()}
                className="px-3.5 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
              >
                <Presentation className="w-4 h-4" />
                <span>{t.home.btnPptx}</span>
              </button>
              <button
                type="button"
                onClick={handleOneClickPaper}
                className="px-3.5 py-2.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center gap-1.5"
              >
                <FileText className="w-4 h-4 text-orange-400" />
                <span>{t.home.btnWord}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleOneClickBundle()}
                className="px-4 py-2.5 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                <span>{t.home.btnAll}</span>
              </button>
            </div>
            <span className="text-[11px] font-semibold text-stone-800">
              {t.home.exportEnglishNote}
            </span>
          </div>
        </div>

        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs font-bold text-stone-900 mb-1.5">
            <span>
              {doneCount} / {totalTasks} {t.home.questsLocked}
            </span>
            <span className="text-[11px] text-orange-950">
              {snapshot.allQuestsComplete ? t.home.puzzleDone : t.home.puzzleHint}
            </span>
          </div>
          <div className="w-full h-3.5 bg-[#e6dad1] border-2 border-stone-500 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                snapshot.allQuestsComplete ? 'bg-emerald-700' : 'bg-orange-600'
              }`}
              style={{ width: `${snapshot.overallPct}%` }}
            />
          </div>
        </div>

        {exportMsg && (
          <div className="p-3 rounded-lg bg-emerald-200 border border-emerald-600 text-xs font-bold text-emerald-950">
            {exportMsg}
          </div>
        )}
      </section>
    );
  }
);
