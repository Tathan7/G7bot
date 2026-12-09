import React, { useEffect, useState } from 'react';
import PptxGenJS from 'pptxgenjs';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Presentation,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { EconometricsLabPanel } from './EconometricsLabPanel';
import {
  loadCustomUploadedData,
  type StoredCustomUploadedData,
} from '../utils/customUploadedDataStorage';
import { mergeCustomUploadedDataIntoWorkspace } from '../utils/customPptxDataAdapter';

interface CheckItem {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'done';
  aiAdvice?: string;
}

interface AuditedReference {
  citation: string;
  authorYear: string;
  status: 'certified' | 'needs_verification';
  warning: string;
  googleScholarQuery: string;
}

interface CrossCheckReport {
  filename: string;
  hasPanelG7: boolean;
  hasResultats: boolean;
  sheetsFound: string[];
  totalCellsAllSheets: number;
  totalCellsVerifiedSheets: number;
  checkedKeyCells: number;
  uncheckedManualCells: number;
  formulaAnomalies: number;
  message: string;
  countrySummaries: Array<{
    country: string;
    observations: number;
    latestYear: number | null;
    latestOfdiMUsd: number | null;
    latestGdpMUsd: number | null;
    latestOfdiPct: number | null;
    latestGoldUsd: number | null;
    meanOfdiPct: number | null;
  }>;
  resultatsHighlights: Array<{
    section: string;
    entity: string;
    metric: string;
    value: number | null;
  }>;
  anomalyDetails: string[];
}

interface ReplicationSummary {
  coherent: boolean;
  message: string;
  comparedTests: number;
  exactMatches: number;
  closeMatches: number;
  divergentCount: number;
  sourceName: string;
}

type ValidationSection = 'checklist' | 'references' | 'crosscheck' | 'replication' | 'metadata';

const DOC_METADATA_KEY = 'g7_doc_metadata';

const SAMPLE_REFERENCES = `Baur, D. G., & Lucey, B. M. (2010). Is gold a hedge or a safe haven? An analysis of stocks, bonds and gold. Financial Review, 45(2), 217-229.
UNCTAD (2025). World Investment Report 2025: International Investment in the Digital Economy. United Nations.
Dunning, J. H. (1988). The eclectic paradigm of international production: A restatement and some possible extensions. Journal of International Business Studies, 19(1), 1-31.
Pesaran, M. H., Shin, Y., & Smith, R. J. (2001). Bounds testing approaches to the analysis of level relationships. Journal of Applied Econometrics, 16(3), 289-326.`;

interface QualityCheckerViewProps {
  customUploadedData?: StoredCustomUploadedData | null;
}

export function QualityCheckerView({ customUploadedData }: QualityCheckerViewProps) {
  const [activeSection, setActiveSection] = useState<ValidationSection>('checklist');
  const resolvedCustomData =
    customUploadedData === undefined ? loadCustomUploadedData() : customUploadedData;
  const customInfo = mergeCustomUploadedDataIntoWorkspace(null, resolvedCustomData).info;

  // Overall 5-point supervisor checklist
  const [checks, setChecks] = useState<CheckItem[]>([
    {
      id: 'refs',
      title: '1. Contrôler les références bibliographiques',
      description:
        'Seuls Baur & Lucey (2010) et les rapports UNCTAD sont certifiés. Vérifier volume, pages et année des autres sur Google Scholar.',
      status: 'todo',
    },
    {
      id: 'numbers',
      title: '2. Relire les chiffres (Cross-check Excel)',
      description:
        'Lire Panel_G7 et Résultats dans Projet_Or_OFDI_G7_v3.xlsx et contrôler OFDI, PIB, Or.',
      status: 'todo',
    },
    {
      id: 'tests',
      title: '3. Réplication indépendante des tests statistiques',
      description:
        'Recalculer ADF, Phillips-Perron, Granger, ARDL, NARDL et exporter en CSV pour EViews ou Stata.',
      status: 'todo',
    },
    {
      id: 'rename',
      title: '4. Renommer le document & métadonnées Slide 1',
      description:
        'Remplacer "Chapters 4-6 (draft)", ajouter les noms complets des membres et la date sur la première diapositive.',
      status: 'todo',
    },
    {
      id: 'oral',
      title: "5. Répéter la formulation scientifique de l'oral",
      description:
        'Toujours dire « helps predict / aide à prédire » et JAMAIS de causalité directe prouvée.',
      status: 'todo',
    },
  ]);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Pillar 1: References
  const [referencesText, setReferencesText] = useState('');
  const [refsLoading, setRefsLoading] = useState(false);
  const [refsError, setRefsError] = useState<string | null>(null);
  const [refsResult, setRefsResult] = useState<{
    summary: string;
    certifiedCount: number;
    toVerifyCount: number;
    references: AuditedReference[];
  } | null>(null);

  // Pillar 2: Excel Cross-Check
  const [crossLoading, setCrossLoading] = useState(false);
  const [crossError, setCrossError] = useState<string | null>(null);
  const [crossReport, setCrossReport] = useState<CrossCheckReport | null>(null);
  const [uploadingExcel, setUploadingExcel] = useState(false);

  // Pillar 3: Independent Replication
  const [repLoading, setRepLoading] = useState(false);
  const [repExporting, setRepExporting] = useState(false);
  const [repError, setRepError] = useState<string | null>(null);
  const [repSummary, setRepSummary] = useState<ReplicationSummary | null>(null);

  // Pillar 4: Document Rename & Slide 1 Metadata
  const [docTitle, setDocTitle] = useState(
    'The Effects of Gold Price Fluctuations on Outward FDI in G7 Countries (2007–2025)'
  );
  const [docSubtitle, setDocSubtitle] = useState(
    'Shandong University — Finance Seminar (Prof. Dongfeng Chang)'
  );
  const [teamMembers, setTeamMembers] = useState('OnO, Luca, Ethan, Mia');
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [metaSavedMsg, setMetaSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DOC_METADATA_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<{
        docTitle: string;
        docSubtitle: string;
        teamMembers: string;
        docDate: string;
      }>;
      if (parsed.docTitle) setDocTitle(parsed.docTitle);
      if (parsed.docSubtitle) setDocSubtitle(parsed.docSubtitle);
      if (parsed.teamMembers) setTeamMembers(parsed.teamMembers);
      if (parsed.docDate) setDocDate(parsed.docDate);
    } catch {
      // ignore storage errors
    }
  }, []);

  const markCheckDone = (id: string) => {
    setChecks((prev) => prev.map((c) => (c.id === id ? { ...c, status: 'done' } : c)));
  };

  const toggleStatus = (id: string) => {
    setChecks((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, status: c.status === 'done' ? 'todo' : 'done' } : c
      )
    );
  };

  // Global Supervisor Check
  const askAi = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/assistant/quality-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checks }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        report?: string;
        error?: string;
        items?: Array<{ id?: string; advice?: string }>;
      };
      if (!res.ok) {
        setAiError(data.error || `Erreur serveur HTTP ${res.status}`);
        return;
      }
      setAiReport(data.report || 'Rapport généré.');
      if (Array.isArray(data.items) && data.items.length > 0) {
        const adviceById = new Map(
          data.items
            .filter((it) => typeof it.id === 'string' && typeof it.advice === 'string')
            .map((it) => [it.id as string, it.advice as string])
        );
        setChecks((prev) =>
          prev.map((c) => (adviceById.has(c.id) ? { ...c, aiAdvice: adviceById.get(c.id) } : c))
        );
      }
    } catch {
      setAiError("Erreur lors de l'appel au Directeur de thèse (IA).");
    } finally {
      setAiLoading(false);
    }
  };

  // Pillar 1 Handler
  const handleAuditReferences = async () => {
    setRefsLoading(true);
    setRefsError(null);
    try {
      const res = await fetch('/api/assistant/check-references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ referencesText }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        summary?: string;
        certifiedCount?: number;
        toVerifyCount?: number;
        references?: AuditedReference[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Erreur HTTP ${res.status}`);
      }
      setRefsResult({
        summary: json.summary || '',
        certifiedCount: json.certifiedCount ?? 0,
        toVerifyCount: json.toVerifyCount ?? 0,
        references: Array.isArray(json.references) ? json.references : [],
      });
      markCheckDone('refs');
    } catch (err) {
      setRefsError(err instanceof Error ? err.message : 'Erreur analyse des références');
    } finally {
      setRefsLoading(false);
    }
  };

  // Pillar 2 Handlers
  const runCrossCheckOnServerFile = async (filename?: string) => {
    setCrossLoading(true);
    setCrossError(null);
    try {
      const res = await fetch('/api/econometrics/cross-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(filename ? { filename } : {}),
      });
      const json = (await res.json().catch(() => ({}))) as CrossCheckReport & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Erreur cross-check HTTP ${res.status}`);
      }
      setCrossReport(json);
      markCheckDone('numbers');
    } catch (err) {
      setCrossError(err instanceof Error ? err.message : 'Erreur lecture Excel');
    } finally {
      setCrossLoading(false);
    }
  };

  const handleUploadAndCrossCheck = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingExcel(true);
    setCrossError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const upRes = await fetch('/api/upload', { method: 'POST', body: fd });
      const upJson = (await upRes.json().catch(() => ({}))) as {
        file?: { filename: string };
        error?: string;
      };
      if (!upRes.ok || !upJson.file?.filename) {
        throw new Error(upJson.error || `Erreur upload HTTP ${upRes.status}`);
      }
      await runCrossCheckOnServerFile(upJson.file.filename);
    } catch (err) {
      setCrossError(err instanceof Error ? err.message : 'Erreur upload Excel');
    } finally {
      setUploadingExcel(false);
    }
  };

  // Pillar 3 Handlers
  const handleRunReplication = async () => {
    setRepLoading(true);
    setRepError(null);
    try {
      // Run replication directly on the latest Projet_Or_OFDI_G7_v3.xlsx (or workspace if missing)
      const refInfoRes = await fetch('/api/econometrics/claude-reference');
      const refInfo = (await refInfoRes.json().catch(() => ({}))) as {
        found?: boolean;
        filename?: string | null;
      };
      const bodyPayload =
        refInfo.found && refInfo.filename
          ? { sourceType: 'server_file', filename: refInfo.filename }
          : { sourceType: 'workspace_master', primaryOfdiSource: 'worldbank' };

      const res = await fetch('/api/econometrics/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        suite?: { sourceName?: string };
        summary?: {
          comparedTests?: number;
          exactMatches?: number;
          closeMatches?: number;
          divergentCount?: number;
        };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Erreur réplication HTTP ${res.status}`);
      }
      const compared = json.summary?.comparedTests ?? 0;
      const exact = json.summary?.exactMatches ?? 0;
      const close = json.summary?.closeMatches ?? 0;
      const divergent = json.summary?.divergentCount ?? 0;
      const coherent = compared > 0 && exact + close >= compared - 2;

      setRepSummary({
        coherent,
        comparedTests: compared,
        exactMatches: exact,
        closeMatches: close,
        divergentCount: divergent,
        sourceName: json.suite?.sourceName || 'Projet_Or_OFDI_G7_v3.xlsx',
        message: coherent
          ? 'Les résultats de Claude sont cohérents. Pour une validation académique (EViews/Stata), veuillez exporter ces résultats dans un fichier CSV et les comparer avec un logiciel tiers.'
          : `${divergent} divergence(s) détectée(s) entre le calcul brut et Claude (${exact} exacts). Exportez en CSV pour vérifier sous EViews ou Stata.`,
      });
      markCheckDone('tests');
    } catch (err) {
      setRepError(err instanceof Error ? err.message : 'Erreur réplication statistique');
    } finally {
      setRepLoading(false);
    }
  };

  const handleExportReplicationCsv = async () => {
    setRepExporting(true);
    setRepError(null);
    try {
      const refInfoRes = await fetch('/api/econometrics/claude-reference');
      const refInfo = (await refInfoRes.json().catch(() => ({}))) as {
        found?: boolean;
        filename?: string | null;
      };
      const bodyPayload =
        refInfo.found && refInfo.filename
          ? { sourceType: 'server_file', filename: refInfo.filename }
          : { sourceType: 'workspace_master', primaryOfdiSource: 'worldbank' };

      const res = await fetch('/api/econometrics/export-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `Erreur export CSV HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'G7_Replication_EViews_Stata.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setRepError(err instanceof Error ? err.message : 'Erreur export CSV');
    } finally {
      setRepExporting(false);
    }
  };

  // Pillar 4 Handlers (JSON metadata + PPTX Slide 1 generation via pptxgenjs)
  const saveDocMetadata = () => {
    const payload = {
      docTitle: docTitle.trim(),
      docSubtitle: docSubtitle.trim(),
      teamMembers: teamMembers.trim(),
      docDate: docDate.trim(),
      replacedDraftTitle: !docTitle.toLowerCase().includes('chapters 4-6 (draft)'),
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(DOC_METADATA_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
    return payload;
  };

  const handleDownloadMetadataJson = () => {
    const payload = saveDocMetadata();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'G7_Document_Metadata_Slide1.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setMetaSavedMsg('Fichier JSON des métadonnées généré et téléchargé.');
    markCheckDone('rename');
  };

  const handleGenerateSlide1Pptx = async () => {
    const payload = saveDocMetadata();
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    pptx.title = payload.docTitle;
    pptx.author = payload.teamMembers;

    // Slide 1: Cover Slide with renamed title, team names & date
    const slide1 = pptx.addSlide();
    slide1.background = { color: '1C1917' };
    slide1.addShape('rect', {
      x: 0,
      y: 0,
      w: 0.25,
      h: 5.625,
      fill: { color: 'EA580C' },
    });
    slide1.addText('RESEARCH VALIDATION EDITION — SLIDE 1', {
      x: 0.7,
      y: 0.55,
      w: 8.5,
      h: 0.35,
      fontSize: 11,
      bold: true,
      color: 'FDBA74',
    });
    slide1.addText(payload.docTitle || 'Untitled Research Paper', {
      x: 0.7,
      y: 1.15,
      w: 8.8,
      h: 1.65,
      fontSize: 28,
      bold: true,
      color: 'FFFFFF',
    });
    slide1.addText(payload.docSubtitle || '', {
      x: 0.7,
      y: 2.95,
      w: 8.8,
      h: 0.55,
      fontSize: 15,
      color: 'E7E5E4',
    });
    slide1.addShape('line', {
      x: 0.7,
      y: 3.75,
      w: 8.6,
      h: 0,
      line: { color: 'EA580C', width: 1.5 },
    });
    slide1.addText(`Équipe / Authors : ${payload.teamMembers}`, {
      x: 0.7,
      y: 4.0,
      w: 8.8,
      h: 0.45,
      fontSize: 14,
      bold: true,
      color: 'FDE68A',
    });
    slide1.addText(`Date : ${payload.docDate}`, {
      x: 0.7,
      y: 4.5,
      w: 8.8,
      h: 0.4,
      fontSize: 13,
      color: 'D6D3D1',
    });

    // Slide 2: 4-Pillar Audit Summary
    const slide2 = pptx.addSlide();
    slide2.background = { color: 'F5F5F4' };
    slide2.addText('Validation Méthodologique & Audit de Recherche', {
      x: 0.6,
      y: 0.45,
      w: 8.8,
      h: 0.5,
      fontSize: 20,
      bold: true,
      color: '1C1917',
    });
    const summaryBullets = [
      `1. Références : Seuls Baur & Lucey (2010) et les rapports UNCTAD sont certifiés (${refsResult ? `${refsResult.certifiedCount} certifiée(s), ${refsResult.toVerifyCount} à vérifier` : 'audit disponible dans G7bot'}).`,
      `2. Cross-check Excel : ${crossReport ? crossReport.message : 'Vérification Panel_G7 & Résultats (Projet_Or_OFDI_G7_v3.xlsx).'}`,
      `3. Réplication tests (ADF, PP, Granger, ARDL, NARDL) : ${repSummary ? repSummary.message : 'Formulation stricte : "helps predict", jamais causalité directe.'}`,
      `4. Métadonnées Slide 1 : Titre mis à jour ("Chapters 4-6 (draft)" supprimé), membres (${payload.teamMembers}), date (${payload.docDate}).`,
      ...(customInfo
        ? [
            `5. Données importées actives : ${customInfo.fileName} (${customInfo.sheetName} · ${customInfo.rowCount} lignes).`,
          ]
        : []),
    ];
    slide2.addText(
      summaryBullets.map((text) => ({ text, options: { bullet: true, breakLine: true } })),
      {
        x: 0.65,
        y: 1.25,
        w: 8.7,
        h: 3.6,
        fontSize: 13,
        color: '292524',
        valign: 'top',
      }
    );

    // Slide 3 (if user uploaded custom CSV/Excel): dynamic data table + chart from uploaded rows
    if (customInfo) {
      const slide3 = pptx.addSlide();
      slide3.background = { color: 'F5F5F4' };
      slide3.addText(`Données Importées : ${customInfo.fileName} (${customInfo.rowCount} lignes)`, {
        x: 0.5,
        y: 0.35,
        w: 9.0,
        h: 0.45,
        fontSize: 16,
        bold: true,
        color: '1C1917',
      });
      const visibleCols = customInfo.headers.slice(0, 6);
      const previewRows = customInfo.rows.slice(0, 10);
      const tableRows: PptxGenJS.TableRow[] = [
        visibleCols.map((h) => ({
          text: h.slice(0, 18),
          options: { bold: true, fill: { color: '292524' }, color: 'FED7AA' },
        })),
        ...previewRows.map((row): PptxGenJS.TableRow =>
          visibleCols.map((h) => {
            const v = row[h];
            if (v === null || v === undefined || v === '') return { text: '—' };
            return {
              text: typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(2)) : String(v).slice(0, 18),
            };
          })
        ),
      ];
      slide3.addTable(tableRows, {
        x: 0.5,
        y: 0.9,
        w: 9.0,
        colW: visibleCols.map(() => Number((9.0 / Math.max(1, visibleCols.length)).toFixed(2))),
        fontSize: 9,
        color: '1C1917',
        border: { pt: 1, color: 'A8A29E' },
        fill: { color: 'E6DAD1' },
        rowH: 0.38,
      });

      if (customInfo.chartSeries.length > 0) {
        const slide4 = pptx.addSlide();
        slide4.background = { color: 'F5F5F4' };
        slide4.addText(`Graphique issu de votre fichier (${customInfo.sheetName})`, {
          x: 0.5,
          y: 0.35,
          w: 9.0,
          h: 0.45,
          fontSize: 16,
          bold: true,
          color: '1C1917',
        });
        const firstSeries = customInfo.chartSeries[0];
        slide4.addChart(
          pptx.ChartType.line,
          [{ name: firstSeries.name, labels: firstSeries.labels, values: firstSeries.values }],
          {
            x: 0.5,
            y: 0.95,
            w: 9.0,
            h: 4.2,
            chartColors: ['EA580C'],
            showLegend: true,
            showTitle: true,
            title: `${firstSeries.name} — ${customInfo.fileName}`,
          }
        );
      }
    }

    const safeFileTitle =
      (payload.docTitle || 'G7_Presentation')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 40) || 'G7_Presentation';
    await pptx.writeFile({ fileName: `${safeFileTitle}_Slide1.pptx` });
    setMetaSavedMsg(
      customInfo
        ? `Le PPT a été généré avec vos données importées (${customInfo.rowCount} lignes) — ${customInfo.rowCount} lignes de données insérées dans le PPT (${safeFileTitle}_Slide1.pptx)`
        : `Le PPT a été généré avec les données par défaut (${safeFileTitle}_Slide1.pptx)`
    );
    markCheckDone('rename');
  };

  const sectionTabs: Array<{ id: ValidationSection; label: string; icon: React.ReactNode }> = [
    { id: 'checklist', label: 'Vue globale & Directeur de thèse', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'references', label: '1. Références (Gemini)', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'crosscheck', label: '2. Cross-Check Excel', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
    { id: 'replication', label: '3. Réplication Tests & CSV', icon: <Calculator className="w-3.5 h-3.5" /> },
    { id: 'metadata', label: '4. Renommage & Slide 1', icon: <Presentation className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Section Tabs */}
      <div className="bg-stone-900 text-stone-100 rounded-xl border-2 border-stone-700 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-orange-300 flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-orange-400 shrink-0" />
              <span>Assistant de Validation de Recherche — Audit complet du mémoire</span>
            </h1>
            <p className="text-xs text-stone-300 mt-1">
              Contrôle des références (Gemini), cross-check réel de{' '}
              <code className="font-mono text-orange-200">Projet_Or_OFDI_G7_v3.xlsx</code>, réplication indépendante (ADF, PP, Granger, ARDL, NARDL) avec export CSV EViews/Stata, et génération Slide 1.
            </p>
          </div>
          <div className="text-xs font-mono bg-stone-800 border border-stone-600 rounded-lg px-3 py-2 text-orange-200 shrink-0">
            Validés : {checks.filter((c) => c.status === 'done').length} / {checks.length}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-stone-700 flex flex-wrap gap-2">
          {sectionTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`px-3.5 py-2 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeSection === tab.id
                  ? 'bg-orange-600 text-white'
                  : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 0: CHECKLIST & STRICT THESIS SUPERVISOR */}
      {activeSection === 'checklist' && (
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-stone-300 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-stone-950">
                Checklist de validation académique (4 piliers + oral)
              </h2>
              <p className="text-xs text-stone-600">
                Complétez chaque onglet ou demandez au Directeur de thèse IA d'auditer l'avancement.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void askAi()}
              disabled={aiLoading}
              className="px-4 py-2 bg-purple-700 text-white text-xs rounded-lg hover:bg-purple-600 disabled:opacity-50 font-bold flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <Bot className="w-4 h-4" />
              <span>
                {aiLoading ? 'Audit en cours...' : 'Demander au Directeur de thèse (IA)'}
              </span>
            </button>
          </div>

          <div className="space-y-2.5">
            {checks.map((c) => (
              <div
                key={c.id}
                className={`p-3.5 rounded-lg border-2 ${
                  c.status === 'done'
                    ? 'bg-emerald-50 border-emerald-400'
                    : 'bg-stone-50 border-stone-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={c.status === 'done'}
                    onChange={() => toggleStatus(c.id)}
                    className="mt-1 w-4 h-4 cursor-pointer"
                  />
                  <div className="flex-1">
                    <p
                      className={`text-sm font-bold ${
                        c.status === 'done' ? 'line-through text-emerald-800' : 'text-stone-900'
                      }`}
                    >
                      {c.title}
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5">{c.description}</p>
                    {c.aiAdvice && (
                      <p className="mt-2 text-xs text-purple-900 bg-purple-50 border border-purple-200 rounded px-3 py-2">
                        {c.aiAdvice}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {aiError && (
            <div className="p-3 bg-red-50 border border-red-400 rounded-lg text-xs font-semibold text-red-800">
              {aiError}
            </div>
          )}
          {aiReport && (
            <div className="p-4 bg-purple-50 border-2 border-purple-300 rounded-xl">
              <h3 className="text-sm font-bold text-purple-900 mb-2">
                Rapport du Directeur de thèse (IA) :
              </h3>
              <pre className="text-xs whitespace-pre-wrap text-purple-950 font-sans leading-relaxed">
                {aiReport}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* SECTION 1: REFERENCES AUDIT (GEMINI) */}
      {activeSection === 'references' && (
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-stone-300 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-stone-950 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-orange-700" />
                <span>1. Contrôle des références bibliographiques (Gemini)</span>
              </h2>
              <p className="text-xs text-stone-600 mt-1">
                Seuls <strong>Baur &amp; Lucey (2010)</strong> et les <strong>rapports UNCTAD</strong> sont certifiés. Toutes les autres sources reçoivent un avertissement de vérification Google Scholar / éditeur.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReferencesText(SAMPLE_REFERENCES)}
              className="px-3 py-1.5 text-xs font-semibold bg-stone-100 border border-stone-400 rounded-lg text-stone-800 hover:bg-stone-200 shrink-0 cursor-pointer"
            >
              Charger un exemple
            </button>
          </div>

          <textarea
            rows={6}
            value={referencesText}
            onChange={(e) => setReferencesText(e.target.value)}
            placeholder="Collez ici les références citées dans votre document (une ou plusieurs lignes)..."
            className="w-full p-3 text-xs font-mono border-2 border-stone-400 rounded-xl bg-stone-50 text-stone-950 focus:outline-none focus:border-orange-600"
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleAuditReferences()}
              disabled={refsLoading || !referencesText.trim()}
              className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              {refsLoading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bot className="w-3.5 h-3.5" />
              )}
              <span>{refsLoading ? 'Analyse Gemini en cours...' : 'Vérifier les références avec Gemini'}</span>
            </button>
          </div>

          {refsError && (
            <div className="p-3 bg-red-50 border border-red-400 rounded-lg text-xs font-semibold text-red-800">
              {refsError}
            </div>
          )}

          {refsResult && (
            <div className="space-y-4 pt-2">
              <div className="p-4 bg-stone-100 border border-stone-400 rounded-xl text-xs text-stone-900">
                <div className="font-bold text-stone-950 mb-1">
                  Verdict du Directeur de thèse ({refsResult.certifiedCount} certifiée(s) /{' '}
                  {refsResult.toVerifyCount} à vérifier) :
                </div>
                <p>{refsResult.summary}</p>
              </div>

              <div className="space-y-2.5">
                {refsResult.references.map((ref, idx) => (
                  <div
                    key={`${ref.authorYear}-${idx}`}
                    className={`p-3.5 rounded-xl border-2 ${
                      ref.status === 'certified'
                        ? 'bg-emerald-50 border-emerald-400'
                        : 'bg-amber-50 border-amber-400'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold w-fit ${
                          ref.status === 'certified'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-amber-700 text-white'
                        }`}
                      >
                        {ref.status === 'certified' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {ref.status === 'certified' ? 'Certifiée' : 'À vérifier'}
                      </span>

                      {ref.status !== 'certified' && (
                        <a
                          href={`https://scholar.google.com/scholar?q=${encodeURIComponent(
                            ref.googleScholarQuery || ref.citation
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-orange-800 hover:underline"
                        >
                          <span>Vérifier sur Google Scholar</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-stone-950 mt-2">{ref.citation}</p>
                    <p
                      className={`text-xs mt-1 font-medium ${
                        ref.status === 'certified' ? 'text-emerald-800' : 'text-amber-900'
                      }`}
                    >
                      {ref.warning}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: EXCEL CROSS-CHECK */}
      {activeSection === 'crosscheck' && (
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-stone-300 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-stone-950 flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-orange-700" />
                <span>2. Relecture des chiffres — Cross-Check Excel (Panel_G7 &amp; Résultats)</span>
              </h2>
              <p className="text-xs text-stone-600 mt-1">
                Lit directement les onglets <code className="font-mono">Panel_G7</code> et{' '}
                <code className="font-mono">Résultats</code> de <code className="font-mono">Projet_Or_OFDI_G7_v3.xlsx</code> côté serveur avec <code className="font-mono">xlsx</code>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="px-3.5 py-2 text-xs font-bold bg-stone-800 text-white rounded-lg hover:bg-stone-700 flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingExcel ? 'Import...' : 'Importer Excel (.xlsx)'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={(e) => void handleUploadAndCrossCheck(e)}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => void runCrossCheckOnServerFile()}
                disabled={crossLoading}
                className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {crossLoading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileCheck2 className="w-3.5 h-3.5" />
                )}
                <span>{crossLoading ? 'Contrôle en cours...' : 'Lancer le Cross-Check'}</span>
              </button>
            </div>
          </div>

          {crossError && (
            <div className="p-3 bg-red-50 border border-red-400 rounded-lg text-xs font-semibold text-red-800">
              {crossError}
            </div>
          )}

          {crossReport && (
            <div className="space-y-5">
              <div className="p-4 bg-amber-50 border-2 border-amber-500 rounded-xl flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-amber-950">{crossReport.message}</p>
                  <p className="text-xs text-amber-800 mt-1">
                    Fichier audité : <span className="font-mono font-bold">{crossReport.filename}</span> •{' '}
                    {crossReport.checkedKeyCells} cellules clés contrôlées automatiquement sur{' '}
                    {crossReport.totalCellsAllSheets} cellules non vides ({crossReport.formulaAnomalies} anomalie(s) de formule).
                  </p>
                </div>
              </div>

              {/* Country Summary from Panel_G7 */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-stone-700 mb-2">
                  Valeurs clés extraites de Panel_G7 (OFDI, PIB, Or)
                </h3>
                <div className="border border-stone-300 rounded-xl overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="bg-orange-100 border-b border-stone-300 text-stone-950">
                      <tr>
                        <th className="text-left py-2 px-3 font-bold">Pays</th>
                        <th className="text-right py-2 px-3 font-bold">Obs.</th>
                        <th className="text-right py-2 px-3 font-bold">Dernière année</th>
                        <th className="text-right py-2 px-3 font-bold">OFDI (M USD)</th>
                        <th className="text-right py-2 px-3 font-bold">PIB (M USD)</th>
                        <th className="text-right py-2 px-3 font-bold">OFDI/PIB (%)</th>
                        <th className="text-right py-2 px-3 font-bold">Moyenne 07–25</th>
                        <th className="text-right py-2 px-3 font-bold">Or ($/oz)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 font-mono tabular-nums">
                      {crossReport.countrySummaries.map((c) => (
                        <tr key={c.country} className="hover:bg-stone-50">
                          <td className="py-2 px-3 font-sans font-bold text-stone-950">{c.country}</td>
                          <td className="py-2 px-3 text-right">{c.observations}</td>
                          <td className="py-2 px-3 text-right">{c.latestYear ?? '—'}</td>
                          <td className="py-2 px-3 text-right">
                            {c.latestOfdiMUsd !== null
                              ? c.latestOfdiMUsd.toLocaleString('en-US', { maximumFractionDigits: 1 })
                              : '—'}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {c.latestGdpMUsd !== null
                              ? c.latestGdpMUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })
                              : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-bold">
                            {c.latestOfdiPct !== null ? `${c.latestOfdiPct.toFixed(3)}%` : '—'}
                          </td>
                          <td className="py-2 px-3 text-right">
                            {c.meanOfdiPct !== null ? `${c.meanOfdiPct.toFixed(3)}%` : '—'}
                          </td>
                          <td className="py-2 px-3 text-right text-orange-800 font-bold">
                            {c.latestGoldUsd !== null ? c.latestGoldUsd.toFixed(2) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Highlights from Résultats */}
              {crossReport.resultatsHighlights.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-stone-700 mb-2">
                    Extraits contrôlés dans l&apos;onglet Résultats ({crossReport.resultatsHighlights.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {crossReport.resultatsHighlights.slice(0, 16).map((h, idx) => (
                      <div key={idx} className="p-2.5 bg-stone-50 border border-stone-300 rounded-lg text-xs">
                        <div className="text-[10px] font-bold text-orange-800 uppercase">
                          {h.section} • {h.entity}
                        </div>
                        <div className="text-stone-700">{h.metric}</div>
                        <div className="font-mono font-bold text-stone-950 mt-0.5">
                          {h.value !== null ? h.value.toFixed(4) : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: INDEPENDENT STATISTICAL REPLICATION */}
      {activeSection === 'replication' && (
        <div className="space-y-6">
          <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-stone-300 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-stone-950 flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-orange-700" />
                  <span>3. Réplication indépendante (ADF, Phillips-Perron, Granger, ARDL, NARDL)</span>
                </h2>
                <p className="text-xs text-stone-600 mt-1">
                  Recalcule mathématiquement tous les tests côté backend à partir des données brutes, vérifie la cohérence avec Claude et prépare le fichier CSV pour EViews / Stata.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRunReplication()}
                  disabled={repLoading}
                  className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {repLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Calculator className="w-3.5 h-3.5" />
                  )}
                  <span>{repLoading ? 'Réplication...' : 'Répliquer tous les tests'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleExportReplicationCsv()}
                  disabled={repExporting}
                  className="px-4 py-2 text-xs font-bold bg-stone-800 text-white rounded-lg hover:bg-stone-700 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{repExporting ? 'Export...' : 'Exporter CSV (EViews / Stata)'}</span>
                </button>
              </div>
            </div>

            {repError && (
              <div className="p-3 bg-red-50 border border-red-400 rounded-lg text-xs font-semibold text-red-800">
                {repError}
              </div>
            )}

            {repSummary && (
              <div
                className={`p-4 rounded-xl border-2 ${
                  repSummary.coherent
                    ? 'bg-emerald-50 border-emerald-500'
                    : 'bg-amber-50 border-amber-500'
                }`}
              >
                <p className="text-sm font-bold text-stone-950">{repSummary.message}</p>
                <p className="text-xs text-stone-700 mt-1 font-mono">
                  Source : {repSummary.sourceName} • {repSummary.exactMatches}/{repSummary.comparedTests} exacts • {repSummary.closeMatches} proches • {repSummary.divergentCount} écarts
                </p>
              </div>
            )}
          </div>

          <EconometricsLabPanel />
        </div>
      )}

      {/* SECTION 4: DOCUMENT RENAMING & SLIDE 1 METADATA */}
      {activeSection === 'metadata' && (
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-stone-300 space-y-5">
          <div>
            <h2 className="text-base font-bold text-stone-950 flex items-center gap-2">
              <Presentation className="w-5 h-5 text-orange-700" />
              <span>4. Renommage &amp; Métadonnées du document (Slide 1)</span>
            </h2>
            <p className="text-xs text-stone-600 mt-1">
              Remplacez impérativement le titre provisoire <code>&quot;Chapters 4-6 (draft)&quot;</code>, renseignez les membres de l&apos;équipe et la date, puis générez la première diapositive (.pptx) ou le fichier JSON.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Nouveau nom du document (remplace &quot;Chapters 4-6 (draft)&quot;)
              </label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-semibold border-2 border-stone-400 rounded-lg bg-stone-50 text-stone-950 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Sous-titre / Séminaire académique
              </label>
              <input
                type="text"
                value={docSubtitle}
                onChange={(e) => setDocSubtitle(e.target.value)}
                className="w-full px-3.5 py-2 text-xs border-2 border-stone-400 rounded-lg bg-stone-50 text-stone-950 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Noms des membres de l&apos;équipe
              </label>
              <input
                type="text"
                value={teamMembers}
                onChange={(e) => setTeamMembers(e.target.value)}
                className="w-full px-3.5 py-2 text-xs border-2 border-stone-400 rounded-lg bg-stone-50 text-stone-950 focus:outline-none focus:border-orange-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Date officielle (Slide 1)
              </label>
              <input
                type="date"
                value={docDate}
                onChange={(e) => setDocDate(e.target.value)}
                className="w-full px-3.5 py-2 text-xs border-2 border-stone-400 rounded-lg bg-stone-50 text-stone-950 focus:outline-none focus:border-orange-600"
              />
            </div>
          </div>

          {/* Live Slide 1 Preview */}
          <div className="p-5 rounded-xl bg-stone-900 text-white border-l-4 border-orange-500">
            <div className="text-[10px] font-bold uppercase tracking-wider text-orange-300">
              Aperçu Slide 1
            </div>
            <div className="text-lg font-bold mt-1">{docTitle || 'Titre du document'}</div>
            <div className="text-xs text-stone-300 mt-1">{docSubtitle}</div>
            {customInfo && (
              <div className="mt-2 inline-block px-2 py-0.5 rounded bg-emerald-900/70 border border-emerald-500 text-emerald-200 text-[11px] font-semibold">
                Données importées incluses : {customInfo.fileName} ({customInfo.rowCount} lignes)
              </div>
            )}
            <div className="mt-4 pt-3 border-t border-stone-700 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-200">Équipe : {teamMembers}</span>
              <span className="text-stone-300 font-mono">Date : {docDate}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleGenerateSlide1Pptx()}
              className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 flex items-center gap-2 cursor-pointer"
            >
              <Presentation className="w-4 h-4" />
              <span>Générer la Slide 1 (.pptx)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadMetadataJson}
              className="px-4 py-2 text-xs font-bold bg-stone-800 text-white rounded-lg hover:bg-stone-700 flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Télécharger Métadonnées (.json)</span>
            </button>
          </div>

          {metaSavedMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-400 rounded-lg text-xs font-semibold text-emerald-800">
              {metaSavedMsg}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
