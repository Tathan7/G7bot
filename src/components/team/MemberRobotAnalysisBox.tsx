import React from 'react';
import { BookOpen, CheckCircle2, ShieldCheck } from 'lucide-react';
import type {
  LanguageCode,
  TeamMemberOwner,
} from '../../types/research';
import { TRANSLATIONS } from '../../i18n/translations';
import type { PuzzlePieceProgress } from '../../utils/documentEngine';
import type { CustomSeriesAnalytics, MemberRobotAnalysisReport } from '../../utils/robotEngine';

interface MemberRobotAnalysisBoxProps {
  language: LanguageCode;
  activeMember: TeamMemberOwner;
  memberPiece: PuzzlePieceProgress;
  coreReport: MemberRobotAnalysisReport;
  isCoreValidated: boolean;
  customAnalytics: Array<{
    dataset: {
      id: string;
      name: string;
      unit: string;
      applyMode: string;
      analysisValidated?: boolean;
    };
    analytics: CustomSeriesAnalytics;
  }>;
  onToggleValidateCoreAnalysis: (member: TeamMemberOwner) => void;
  onToggleValidateDataset: (member: TeamMemberOwner, datasetId: string) => void;
}

export const MemberRobotAnalysisBox: React.FC<MemberRobotAnalysisBoxProps> = React.memo(
  ({
    language,
    activeMember,
    memberPiece,
    coreReport,
    isCoreValidated,
    customAnalytics,
    onToggleValidateCoreAnalysis,
    onToggleValidateDataset,
  }) => {
    const t = TRANSLATIONS[language];
    const memberInfo = t.roster[activeMember];

    const coreHeadline =
      language === 'fr'
        ? coreReport.headlineFr
        : language === 'zh'
        ? coreReport.headlineZh
        : coreReport.headlineEn;
    const coreVerdict =
      language === 'fr'
        ? coreReport.verdictFr
        : language === 'zh'
        ? coreReport.verdictZh
        : coreReport.verdictEn;
    const coreCourse =
      language === 'fr'
        ? coreReport.courseLinkFr
        : language === 'zh'
        ? coreReport.courseLinkZh
        : coreReport.courseLinkEn;

    return (
      <section className="bg-[#f2e4d8] border-2 border-orange-500 rounded-xl overflow-hidden">
        <div className="px-5 py-4 bg-stone-800 text-stone-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-orange-200 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-orange-400" />
              <span>
                {t.team.botAnalysisHeading} · {memberInfo.name}
              </span>
            </h3>
            <p className="text-xs text-stone-300 mt-0.5">{t.team.botAnalysisSub}</p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-bold ${
              memberPiece.pendingAnalysesCount === 0
                ? 'bg-emerald-700 text-white'
                : 'bg-orange-600 text-white'
            }`}
          >
            {memberPiece.pendingAnalysesCount === 0
              ? t.home.allAnalysesValid
              : `${memberPiece.pendingAnalysesCount} ${t.home.pendingAnalysesLabel}`}
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div
            className={`p-4 rounded-xl border-2 space-y-3 ${
              isCoreValidated
                ? 'bg-emerald-200/45 border-emerald-600'
                : 'bg-orange-200/70 border-orange-500'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-orange-900">
                  {t.team.coreAnalysisTitle} {memberInfo.name}
                </div>
                <div className="text-sm font-bold text-stone-950">{coreHeadline}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                    isCoreValidated
                      ? 'bg-emerald-700 text-white'
                      : 'bg-stone-800 text-orange-200'
                  }`}
                >
                  {isCoreValidated
                    ? t.team.analysisValidatedBadge
                    : t.team.analysisPendingBadge}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleValidateCoreAnalysis(activeMember)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                    isCoreValidated
                      ? 'bg-[#e6dad1] border border-stone-500 text-stone-900 hover:bg-orange-100'
                      : 'bg-emerald-700 text-white hover:bg-emerald-800'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {isCoreValidated ? t.team.recheckAnalysisBtn : t.team.validateAnalysisBtn}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {coreReport.metrics.map((m) => (
                <div
                  key={m.label}
                  className="p-2.5 rounded-lg bg-[#e6dad1] border border-stone-400"
                >
                  <div className="text-[10px] font-bold text-stone-700">{m.label}</div>
                  <div className="text-xs font-bold font-mono tabular-nums text-stone-950 mt-0.5">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>

            <p className="text-xs text-stone-900 leading-relaxed">{coreVerdict}</p>
            <div className="text-[11px] font-semibold text-orange-950 bg-[#e6dad1] border border-orange-400 rounded-lg px-3 py-2 flex items-start gap-2">
              <BookOpen className="w-3.5 h-3.5 text-orange-700 shrink-0 mt-0.5" />
              <span>{coreCourse}</span>
            </div>
          </div>

          {customAnalytics.map(({ dataset, analytics }) => {
            const dsValid = Boolean(dataset.analysisValidated);
            return (
              <div
                key={dataset.id}
                className={`p-4 rounded-xl border-2 space-y-3 ${
                  dsValid
                    ? 'bg-emerald-200/45 border-emerald-600'
                    : 'bg-orange-200/75 border-orange-600'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-orange-900">
                      CSV · {dataset.unit} · {dataset.applyMode}
                    </div>
                    <div className="text-sm font-bold text-stone-950">{dataset.name}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                        dsValid ? 'bg-emerald-700 text-white' : 'bg-orange-600 text-white'
                      }`}
                    >
                      {dsValid ? t.team.analysisValidatedBadge : t.team.analysisPendingBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleValidateDataset(activeMember, dataset.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                        dsValid
                          ? 'bg-[#e6dad1] border border-stone-500 text-stone-900 hover:bg-orange-100'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {dsValid ? t.team.recheckAnalysisBtn : t.team.validateAnalysisBtn}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">N (Years)</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.n}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">Mean</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.mean.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">Min / Max</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.min.toFixed(1)} / {analytics.max.toFixed(1)}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">Corr r(ln Gold)</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.corrWithGoldR !== null ? analytics.corrWithGoldR.toFixed(3) : 'n/a'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-[#e6dad1] border border-stone-400">
                    <div className="text-[10px] font-bold text-stone-700">p-value</div>
                    <div className="text-xs font-bold font-mono tabular-nums text-stone-950">
                      {analytics.corrWithGoldP !== null ? analytics.corrWithGoldP.toFixed(3) : 'n/a'}
                    </div>
                  </div>
                </div>

                {analytics.n < 8 && (
                  <div className="text-[11px] font-semibold text-orange-950 bg-[#f2e4d8] border border-orange-500 rounded px-2.5 py-1.5">
                    {language === 'fr'
                      ? `Attention échantillon court (N=${analytics.n} < 8) : le Robot conserve cette série à titre descriptif sans sur-interpréter une régression ARDL.`
                      : language === 'zh'
                      ? `注意样本较短 (N=${analytics.n} < 8)：机器人仅作描述性统计展示，不对短序列做过度ARDL因果推断。`
                      : `Short sample notice (N=${analytics.n} < 8): Robot reports descriptive & correlation metrics safely without over-fitting ARDL.`}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    );
  }
);
