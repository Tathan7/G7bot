import React, { useMemo, useState } from 'react';
import { FileText, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import type {
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  MemberWrittenNote,
  TeamMemberOwner,
  WorkspaceApiResponse,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import { resolveGoldPrice } from '../../utils/documentEngine';
import { parseCustomCsvOrText, type CustomSeriesAnalytics } from '../../utils/robotEngine';
import { DualSeriesSvgChart } from '../SvgCharts';
import type { MemberSubTab } from '../TeamMembersView';

const EXAMPLE_CSV_BY_MEMBER: Record<
  TeamMemberOwner,
  { name: string; unit: string; mode: MemberCustomSeries['applyMode']; csv: string }
> = {
  ethan: {
    name: 'Canadian Mining M&A Deals (Custom)',
    unit: 'Deals',
    mode: 'ma_deals',
    csv: '2016, 18\n2017, 22\n2018, 19\n2019, 25\n2020, 29\n2021, 34\n2022, 31\n2023, 27\n2024, 38',
  },
  ono: {
    name: 'G7 Supplemental Outward Stock',
    unit: 'B USD',
    mode: 'supplemental_chart',
    csv: '2015, 6100\n2016, 6350\n2017, 6900\n2018, 6720\n2019, 7180\n2020, 7450\n2021, 8020\n2022, 8390\n2023, 8650\n2024, 9120',
  },
  luca: {
    name: 'Germany Mining Alternative Proxy',
    unit: 'M EUR',
    mode: 'supplemental_chart',
    csv: '2015, 420\n2016, 390\n2017, 455\n2018, 510\n2019, 480\n2020, 445\n2021, 530\n2022, 610\n2023, 590',
  },
  via: {
    name: 'LBMA Gold Verification Series',
    unit: 'USD/oz',
    mode: 'gold_override',
    csv: '2020, 1769.64\n2021, 1798.61\n2022, 1800.09\n2023, 1940.54\n2024, 2386.20\n2025, 3120.00',
  },
  groupe: {
    name: 'Global Geopolitical Risk Index',
    unit: 'Index',
    mode: 'supplemental_chart',
    csv: '2015, 92\n2016, 98\n2017, 105\n2018, 112\n2019, 108\n2020, 125\n2021, 118\n2022, 165\n2023, 148\n2024, 155',
  },
};

interface MemberDataWorkshopProps {
  language: LanguageCode;
  activeMember: TeamMemberOwner;
  workspaceData: WorkspaceApiResponse | null;
  manualGoldOverrides: Record<number, number | null>;
  memberData: MemberDataMap;
  customAnalytics: Array<{
    dataset: MemberCustomSeries;
    analytics: CustomSeriesAnalytics;
  }>;
  slidesCount: number;
  applyMode: MemberCustomSeries['applyMode'];
  datasetUnit: string;
  onChangeApplyMode: (mode: MemberCustomSeries['applyMode']) => void;
  onChangeDatasetUnit: (unit: string) => void;
  onAddMemberDataset: (
    member: TeamMemberOwner,
    dataset: Omit<MemberCustomSeries, 'id' | 'createdAt'>
  ) => void;
  onDeleteMemberDataset: (member: TeamMemberOwner, datasetId: string) => void;
  onToggleValidateDataset: (member: TeamMemberOwner, datasetId: string) => void;
  onAddMemberNote: (member: TeamMemberOwner, note: Omit<MemberWrittenNote, 'id' | 'createdAt'>) => void;
  onDeleteMemberNote: (member: TeamMemberOwner, noteId: string) => void;
  onChangeSubTab: (sub: MemberSubTab) => void;
}

export const MemberDataWorkshop: React.FC<MemberDataWorkshopProps> = React.memo(
  ({
    language,
    activeMember,
    workspaceData,
    manualGoldOverrides,
    memberData,
    customAnalytics,
    slidesCount,
    applyMode,
    datasetUnit,
    onChangeApplyMode,
    onChangeDatasetUnit,
    onAddMemberDataset,
    onDeleteMemberDataset,
    onToggleValidateDataset,
    onAddMemberNote,
    onDeleteMemberNote,
    onChangeSubTab,
  }) => {
    const t = TRANSLATIONS[language];
    const memberInfo = t.roster[activeMember];
    const contrib = memberData[activeMember] ?? { datasets: [], notes: [] };

    const [datasetName, setDatasetName] = useState('');
    const [csvInputText, setCsvInputText] = useState('');
    const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
    const [noteTitle, setNoteTitle] = useState('');
    const [noteContent, setNoteContent] = useState('');
    const [includeInPaper, setIncludeInPaper] = useState(true);

    const parsedPreviewPoints = useMemo(() => parseCustomCsvOrText(csvInputText), [csvInputText]);

    const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      setCsvInputText(text);
      if (!datasetName.trim()) {
        setDatasetName(file.name.replace(/\.[^.]+$/, ''));
      }
      e.target.value = '';
    };

    const handleSaveDataset = (e: React.FormEvent) => {
      e.preventDefault();
      if (parsedPreviewPoints.length === 0) {
        setCsvFeedback(
          language === 'fr'
            ? 'Aucune ligne "Année, Valeur" valide détectée (ex: 2020, 1769.6).'
            : language === 'zh'
            ? '未检测到有效的“年份, 数值”格式行（例如：2020, 1769.6）。'
            : 'No valid "Year, Value" rows detected (e.g., 2020, 1769.6).'
        );
        return;
      }
      const cleanName =
        datasetName.trim() || `${memberInfo.name} Series (${parsedPreviewPoints.length}y)`;
      onAddMemberDataset(activeMember, {
        name: cleanName,
        unit: datasetUnit.trim() || 'Unit',
        applyMode,
        points: parsedPreviewPoints,
      });
      setCsvInputText('');
      setDatasetName('');
      setCsvFeedback(
        language === 'fr'
          ? `Série "${cleanName}" (${parsedPreviewPoints.length} années) intégrée au Robot ! Analyse recalculée ci-dessous pour vérification et validation.`
          : language === 'zh'
          ? `已将 "${cleanName}" (${parsedPreviewPoints.length} 个年份) 发送给机器人，请核对并确认下方自动生成的分析结果！`
          : `Dataset "${cleanName}" (${parsedPreviewPoints.length} yrs) sent to Robot! Recomputed analysis awaits your validation.`
      );
      setTimeout(() => setCsvFeedback(null), 5000);
    };

    const handleSaveNote = (e: React.FormEvent) => {
      e.preventDefault();
      if (!noteContent.trim()) return;
      onAddMemberNote(activeMember, {
        title: noteTitle.trim() || `${memberInfo.name} Finding`,
        content: noteContent.trim(),
        includeInPaper,
      });
      setNoteTitle('');
      setNoteContent('');
    };

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveDataset}
            className="lg:col-span-7 bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-5 space-y-4"
          >
            <div className="border-b border-stone-400 pb-3">
              <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                <Upload className="w-4 h-4 text-orange-700" />
                <span>{t.team.uploadCsvTitle}</span>
              </h3>
              <p className="text-xs text-stone-700 mt-1">{t.team.uploadCsvDesc}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-stone-900 mb-1">
                  {t.team.datasetNameLabel}
                </label>
                <input
                  type="text"
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  placeholder={EXAMPLE_CSV_BY_MEMBER[activeMember].name}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-stone-900 mb-1">
                  {t.team.unitLabel}
                </label>
                <input
                  type="text"
                  value={datasetUnit}
                  onChange={(e) => onChangeDatasetUnit(e.target.value)}
                  placeholder="M$, Deals, USD/oz..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-stone-900 mb-1">
                {t.team.modeLabel}
              </label>
              <select
                value={applyMode}
                onChange={(e) =>
                  onChangeApplyMode(e.target.value as MemberCustomSeries['applyMode'])
                }
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#e6dad1] text-stone-950 font-semibold"
              >
                <option value="supplemental_chart">{t.team.modeSupplemental}</option>
                <option value="gold_override">{t.team.modeGold}</option>
                <option value="ma_deals">{t.team.modeMa}</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5 text-orange-400" />
                <span>{t.team.importFileLabel}</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={(e) => void handleCsvFileUpload(e)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const ex = EXAMPLE_CSV_BY_MEMBER[activeMember];
                  setDatasetName(ex.name);
                  onChangeDatasetUnit(ex.unit);
                  onChangeApplyMode(ex.mode);
                  setCsvInputText(ex.csv);
                }}
                className="px-3 py-1.5 text-xs font-bold bg-orange-200 border border-orange-500 text-stone-950 rounded-lg hover:bg-orange-300"
              >
                {t.team.loadExampleBtn}
              </button>
              {parsedPreviewPoints.length > 0 && (
                <span className="text-xs font-bold text-emerald-800 bg-emerald-200 px-2.5 py-1 rounded-md">
                  ✓ {parsedPreviewPoints.length} yrs ({parsedPreviewPoints[0].year}–
                  {parsedPreviewPoints[parsedPreviewPoints.length - 1].year})
                </span>
              )}
            </div>

            <textarea
              rows={6}
              value={csvInputText}
              onChange={(e) => setCsvInputText(e.target.value)}
              placeholder={t.team.pastePlaceholder}
              className="w-full p-3 text-xs font-mono rounded-lg border-2 border-stone-500 bg-[#e6dad1] text-stone-950 placeholder:text-stone-600 focus:outline-none focus:border-orange-600"
            />

            {csvFeedback && (
              <div className="p-2.5 rounded-lg bg-emerald-200 border border-emerald-600 text-xs font-bold text-emerald-950">
                {csvFeedback}
              </div>
            )}

            <button
              type="submit"
              className="w-full px-4 py-2.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.team.saveDatasetBtn}</span>
            </button>
          </form>

          <form
            onSubmit={handleSaveNote}
            className="lg:col-span-5 bg-orange-200/80 border-2 border-orange-500 rounded-xl p-5 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="border-b border-orange-400 pb-3">
                <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-orange-800" />
                  <span>{t.team.writeNoteTitle}</span>
                </h3>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-900 mb-1">
                  {t.team.noteTitleLabel}
                </label>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder={`${memberInfo.name} Analysis Note`}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-stone-500 bg-[#f2e4d8] text-stone-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-900 mb-1">
                  {t.team.noteBodyLabel}
                </label>
                <textarea
                  rows={6}
                  required
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="..."
                  className="w-full p-3 text-xs rounded-lg border border-stone-500 bg-[#f2e4d8] text-stone-950"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeInPaper}
                  onChange={(e) => setIncludeInPaper(e.target.checked)}
                  className="accent-orange-600"
                />
                <span>PPT & Word Paper Auto-Include</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full px-4 py-2.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4 text-orange-400" />
              <span>{t.team.saveNoteBtn}</span>
            </button>
          </form>
        </div>

        {(customAnalytics.length > 0 || contrib.notes.length > 0) && (
          <section className="bg-orange-200 border-2 border-orange-600 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-orange-400 pb-3">
              <div>
                <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-700" />
                  <span>{t.team.recalcLiveTitle}</span>
                </h3>
                <p className="text-xs text-stone-800 mt-0.5">{t.team.recalcLiveDesc}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onChangeSubTab('curves_analysis')}
                  className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700"
                >
                  {t.team.viewCurvesBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubTab('my_slides')}
                  className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700"
                >
                  {t.team.viewSlidesBtn} ({slidesCount})
                </button>
              </div>
            </div>

            {customAnalytics[0] && (
              <DualSeriesSvgChart
                title={`${customAnalytics[0].dataset.name} (${customAnalytics[0].dataset.unit}) vs Gold`}
                subtitle={`N=${customAnalytics[0].analytics.n} · Mean=${customAnalytics[0].analytics.mean.toFixed(2)} · ${
                  customAnalytics[0].analytics.corrWithGoldR !== null
                    ? `r(ln Gold)=${customAnalytics[0].analytics.corrWithGoldR.toFixed(3)} (p=${customAnalytics[0].analytics.corrWithGoldP?.toFixed(3)})`
                    : 'N < 4 paired years'
                }`}
                points={customAnalytics[0].dataset.points.map((pt) => ({
                  year: pt.year,
                  leftValue: pt.value,
                  rightValue: resolveGoldPrice(
                    workspaceData,
                    manualGoldOverrides,
                    pt.year,
                    memberData
                  ),
                }))}
                leftLabel={customAnalytics[0].dataset.name}
                rightLabel="Gold ($/oz)"
              />
            )}
          </section>
        )}

        <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-bold text-stone-950">
            {t.team.myDataTitle} ({contrib.datasets.length + contrib.notes.length})
          </h3>
          {contrib.datasets.length === 0 && contrib.notes.length === 0 ? (
            <p className="text-xs text-stone-700">{t.team.noCustomData}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customAnalytics.map(({ dataset, analytics }) => {
                const dsValid = Boolean(dataset.analysisValidated);
                return (
                  <div
                    key={dataset.id}
                    className={`p-4 rounded-xl border-2 space-y-2.5 text-xs ${
                      dsValid
                        ? 'bg-emerald-200/45 border-emerald-600'
                        : 'bg-[#e6dad1] border-orange-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-stone-950">{dataset.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            dsValid ? 'bg-emerald-700 text-white' : 'bg-orange-600 text-white'
                          }`}
                        >
                          {dsValid ? t.team.analysisValidatedBadge : t.team.analysisPendingBadge}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteMemberDataset(activeMember, dataset.id)}
                          className="p-1 text-stone-600 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="font-mono text-stone-800">
                      N={analytics.n} · Mean={analytics.mean.toFixed(2)} {dataset.unit} · Min=
                      {analytics.min.toFixed(2)} · Max={analytics.max.toFixed(2)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-orange-800">
                        {analytics.corrWithGoldR !== null
                          ? `Corr vs ln(Gold): r = ${analytics.corrWithGoldR.toFixed(3)} (p = ${analytics.corrWithGoldP?.toFixed(3)})`
                          : 'N < 4 paired years with Gold'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleValidateDataset(activeMember, dataset.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                          dsValid
                            ? 'bg-[#f2e4d8] border border-stone-500 text-stone-900'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {dsValid ? t.team.recheckAnalysisBtn : t.team.validateAnalysisBtn}
                      </button>
                    </div>
                  </div>
                );
              })}

              {contrib.notes.map((n) => (
                <div
                  key={n.id}
                  className="p-4 rounded-xl bg-orange-200/70 border border-orange-500 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-stone-950">{n.title}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteMemberNote(activeMember, n.id)}
                      className="p-1 text-stone-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-stone-800 leading-relaxed">{n.content}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }
);
