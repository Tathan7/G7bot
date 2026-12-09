import React, { useState } from 'react';
import { Presentation } from 'lucide-react';
import type { LanguageCode } from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import type {
  MemberSlidePreviewSpec,
  PptxGenerationResult,
} from '../../utils/documentEngine';

interface MemberSlidesPreviewProps {
  language: LanguageCode;
  memberSlides: MemberSlidePreviewSpec[];
  onDownloadPptx: () => Promise<PptxGenerationResult | void>;
}

export const MemberSlidesPreview: React.FC<MemberSlidesPreviewProps> = React.memo(
  ({ language, memberSlides, onDownloadPptx }) => {
    const t = TRANSLATIONS[language];
    const [pptMsg, setPptMsg] = useState<string | null>(null);

    const handleDownload = async () => {
      const result = await onDownloadPptx();
      if (result && result.usedCustomData) {
        setPptMsg(`Le PPT a été généré avec vos données importées (${result.rowCount} lignes)`);
      } else {
        setPptMsg(
          language === 'fr'
            ? 'Le PPT a été généré avec les données par défaut (aucun fichier importé)'
            : language === 'zh'
            ? '已使用默认数据生成包含你所有最新内容的完整 PPT (.pptx)！'
            : 'PowerPoint (.pptx) generated with default dataset (no custom file imported).'
        );
      }
      setTimeout(() => setPptMsg(null), 4000);
    };

    return (
      <div className="space-y-6">
        <div className="bg-orange-200 border-2 border-orange-500 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-stone-950">{t.team.slidesPreviewTitle}</h3>
            <p className="text-xs text-stone-800 mt-0.5">{t.team.slidesPreviewDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="px-4 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5 shrink-0"
          >
            <Presentation className="w-4 h-4" />
            <span>{t.team.downloadMemberPptBtn}</span>
          </button>
        </div>

        {pptMsg && (
          <div className="p-3 rounded-lg bg-emerald-200 border border-emerald-600 text-xs font-bold text-emerald-950">
            {pptMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6">
          {memberSlides.map((slide) => (
            <div
              key={slide.id}
              className="rounded-xl border-2 border-stone-600 overflow-hidden shadow-sm bg-[#f2e4d8]"
            >
              <div className="bg-stone-800 border-b-4 border-orange-600 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-bold text-orange-200">{slide.title}</h4>
                  <p className="text-xs text-stone-300 mt-0.5">{slide.subtitle}</p>
                </div>
                <span className="px-2.5 py-1 rounded bg-orange-600 text-white text-[11px] font-bold">
                  {slide.badge}
                </span>
              </div>

              <div className="p-6 space-y-4">
                {slide.bullets.length > 0 && (
                  <ul className="space-y-2 text-xs text-stone-900">
                    {slide.bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-bold text-orange-700">•</span>
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {slide.tableHeaders && slide.tableRows && (
                  <div className="overflow-x-auto border border-stone-400 rounded-lg">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-stone-800 text-orange-200">
                          {slide.tableHeaders.map((h) => (
                            <th key={h} className="text-left py-2 px-3 font-bold">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-400 font-mono tabular-nums">
                        {slide.tableRows.map((row, idx) => (
                          <tr key={idx} className="bg-[#e6dad1]">
                            {row.map((cell, cIdx) => (
                              <td key={cIdx} className="py-1.5 px-3 text-stone-900">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
);
