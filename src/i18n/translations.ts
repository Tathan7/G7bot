import type { LanguageCode, TeamMemberOwner, WorkspaceTab } from '../types/research';

export interface AppStrings {
  appName: string;
  botButton: string;
  refreshButton: string;
  refreshing: string;
  uiMode: {
    base: string;
    futuristic: string;
  };
  folders: Record<WorkspaceTab, { num: string; label: string; hint: string }>;
  roster: Record<TeamMemberOwner, { name: string; part: string; scope: string; action: string }>;
  home: {
    robotBadge: string;
    heroTitle: string;
    heroDesc: string;
    btnPptx: string;
    btnWord: string;
    btnAll: string;
    questsLocked: string;
    puzzleDone: string;
    puzzleHint: string;
    robotDidTitle: string;
    robotNeedsTitle: string;
    openMemberFolder: string;
    validateBtn: string;
    lockedBadge: string;
    validateAllBtn: string;
    openFolderHeading: string;
    openFolderSub: string;
    settingsHeading: string;
    settingsSub: string;
    tasksHeading: string;
    tasksSub: string;
    addTaskBtn: string;
    searchPlaceholder: string;
    importCsvBtn: string;
    fixHereBtn: string;
    exportEnglishNote: string;
    shuffleOrphansBtn: string;
    randomlyAssignedBadge: string;
    memberFoldersTitle: string;
    memberFoldersSub: string;
    downstreamTitle: string;
    downstreamArrow: string;
    pendingAnalysesLabel: string;
    allAnalysesValid: string;
    addCsvShort: string;
  };
  team: {
    headerTitle: string;
    askBotMember: string;
    puzzlePiece: string;
    quests: string;
    validateMemberBtn: string;
    subTabs: {
      robot_tasks: string;
      add_data: string;
      curves_analysis: string;
      my_slides: string;
    };
    robotNeedsHeading: string;
    robotAutoDoneHeading: string;
    uploadCsvTitle: string;
    uploadCsvDesc: string;
    datasetNameLabel: string;
    unitLabel: string;
    modeLabel: string;
    modeSupplemental: string;
    modeGold: string;
    modeMa: string;
    pastePlaceholder: string;
    importFileLabel: string;
    loadExampleBtn: string;
    saveDatasetBtn: string;
    writeNoteTitle: string;
    noteTitleLabel: string;
    noteBodyLabel: string;
    saveNoteBtn: string;
    myDataTitle: string;
    noCustomData: string;
    slidesPreviewTitle: string;
    slidesPreviewDesc: string;
    downloadMemberPptBtn: string;
    curvesTitle: string;
    curvesDesc: string;
    recalcLiveTitle: string;
    recalcLiveDesc: string;
    viewCurvesBtn: string;
    viewSlidesBtn: string;
    botAnalysisHeading: string;
    botAnalysisSub: string;
    validateAnalysisBtn: string;
    analysisValidatedBadge: string;
    analysisPendingBadge: string;
    recheckAnalysisBtn: string;
    coreAnalysisTitle: string;
  };
  alarms: {
    title: string;
    sub: string;
    critical: string;
    warning: string;
    resolved: string;
    all: string;
    active: string;
    verifyBtn: string;
    reopenBtn: string;
    notePlaceholder: string;
  };
  datalab: {
    title: string;
    sub: string;
    copyCountry: string;
    downloadMaster: string;
    tabs: {
      master: string;
      wb_vs_oecd: string;
      macro: string;
      gold_editor: string;
    };
  };
  econometrics: {
    title: string;
    sub: string;
    tabs: {
      all_charts: string;
      country: string;
      g7_compare: string;
      code_export: string;
    };
    allChartsBanner: string;
    openDetail: string;
  };
  extensions: {
    title: string;
    sub: string;
    maTitle: string;
    auditTitle: string;
    exclude2023: string;
  };
  defense: {
    title: string;
    sub: string;
    exportLangLabel: string;
    exportLangEn: string;
    exportLangApp: string;
    btnPptx: string;
    btnWord: string;
    btnAll: string;
    slidesPlanTitle: string;
    paperFullTitle: string;
    copyPaper: string;
    copiedPaper: string;
    juryTitle: string;
  };
  bot: {
    title: string;
    sub: string;
    welcome: string;
    quickTitle: string;
    starters: string[];
    placeholder: string;
    send: string;
    thinking: string;
    actionsApplied: string;
  };
}

export const TRANSLATIONS: Record<LanguageCode, AppStrings> = {
  fr: {
    appName: 'Robot Or & G7',
    botButton: 'Bot IA Tout-Puissant',
    refreshButton: 'Actualiser les chiffres',
    refreshing: 'Mise à jour...',
    uiMode: {
      base: 'Base',
      futuristic: 'Futuriste',
    },
    folders: {
      overview: { num: 'Dossier 1', label: 'Dossiers Équipe', hint: 'Entrée par membre' },
      team: { num: 'Dossier 2', label: 'Équipe (4)', hint: 'OnO · Luca · Ethan · Mia' },
      alarms: { num: 'Dossier 3', label: 'Alertes', hint: 'Points à vérifier' },
      datalab: { num: 'Dossier 4', label: 'Excel G7', hint: 'OnO (P1) & Mia (P4)' },
      econometrics: { num: 'Dossier 5', label: 'Courbes (7)', hint: 'Graphes & ARDL live' },
      extensions: { num: 'Dossier 6', label: 'Mines & M&A', hint: 'Luca (P2) & Ethan (P3)' },
      defense: { num: 'Dossier 7', label: 'PPT & Texte', hint: 'Moteur Auto complet' },
      quality: { num: 'Dossier 8', label: 'Vérification', hint: 'Relecture IA & Oral' },
      my_data: { num: 'Dossier 9', label: 'Import & Mes Données', hint: 'CSV / Excel & IA' },
    },
    roster: {
      ono: {
        name: 'OnO',
        part: 'Partie 1 · Flux OFDI G7',
        scope: 'Flux annuels OFDI & PIB des 7 pays G7 (2007–2025) : USA, CAN, GBR, FRA, DEU, ITA, JPN.',
        action: 'Voir Tableaux G7',
      },
      luca: {
        name: 'Luca',
        part: 'Partie 2 · Secteurs Mines/Usines',
        scope: 'Mining & Quarrying vs Manufacturing (Canada, USA, Japon) + audit Allemagne confidentielle.',
        action: 'Voir Mines & Usines',
      },
      ethan: {
        name: 'Ethan',
        part: 'Partie 3 · M&A & Entreprises',
        scope: 'M&A sortant Allemagne (2008–2022) + audit Barrick EDGAR / Agnico / M&A Japon.',
        action: 'Voir Audit M&A',
      },
      via: {
        name: 'Mia',
        part: 'Partie 4 · Séries Macro & Or',
        scope: 'DFII10, BAA10Y, T10Y2Y, DTWEXBGS, taux FX standardisés & prix annuel de l’Or.',
        action: 'Voir Macro & Or',
      },
      groupe: {
        name: 'Groupe',
        part: 'Finale · Synthèse & Oral',
        scope: 'Modèles ARDL des 7 pays, mémoire 6 chapitres, PowerPoint 10+ slides et oral Shandong.',
        action: 'Voir Courbes G7',
      },
    },
    home: {
      robotBadge: 'Moteur Robot Autonome · Puzzle',
      heroTitle: 'Le Robot réalise l’analyse, les courbes, le texte et le PowerPoint automatiquement',
      heroDesc:
        'Ce que le Robot ne peut pas deviner seul (données manquantes ou vérifications humaines) devient une tâche claire dans le dossier de la bonne personne, avec envoi direct de CSV ou texte.',
      btnPptx: 'PowerPoint (.pptx)',
      btnWord: 'Mémoire (.doc)',
      btnAll: 'Tout Assembler & Télécharger',
      questsLocked: 'quêtes verrouillées',
      puzzleDone: 'PUZZLE COMPLET — TOUS LES DOCUMENTS SONT PRÊTS !',
      puzzleHint: 'Chaque quête = une simple vérification dans le dossier d’un membre : vérifiez/ajoutez un CSV si besoin puis cliquez Valider',
      robotDidTitle: 'Ce que le Robot a déjà calculé tout seul :',
      robotNeedsTitle: 'Ce que le Robot vous demande de vérifier ou compléter :',
      openMemberFolder: 'Ouvrir son dossier',
      validateBtn: 'Valider',
      lockedBadge: 'VERROUILLÉ',
      validateAllBtn: 'Tout Valider (100%)',
      openFolderHeading: 'Ouvrir un Dossier',
      openFolderSub: 'Chaque dossier montre en temps réel les données, courbes, slides et alertes.',
      settingsHeading: '3 Réglages du Moteur Robot (modifiables aussi par le Bot IA)',
      settingsSub: 'Chaque clic recalcule immédiatement les 7 courbes, le texte et les slides PowerPoint.',
      tasksHeading: 'Toutes les tâches réparties par membre',
      tasksSub: 'Le Robot crée des tâches dès qu’une donnée manque ou nécessite une validation humaine.',
      addTaskBtn: 'Ajouter une tâche',
      searchPlaceholder: 'Chercher une tâche...',
      importCsvBtn: 'Importer CSV',
      fixHereBtn: 'Corriger ici',
      exportEnglishNote: 'Exports Word/PPT en anglais pour Shandong',
      shuffleOrphansBtn: 'Répartir aléatoirement les manques',
      randomlyAssignedBadge: 'Attribué aléatoirement',
      memberFoldersTitle: '1. Les Dossiers de Chacun (Point d’entrée principal)',
      memberFoldersSub:
        'Chaque membre gère ses données, ajoute ses CSV/textes et valide les analyses du Robot. Tout le reste de l’application en découle automatiquement.',
      downstreamTitle: '2. Ce qui découle automatiquement de vos dossiers',
      downstreamArrow: 'Vos dossiers alimentent en direct les courbes G7, le Mémoire (.doc) et le PowerPoint (.pptx)',
      pendingAnalysesLabel: 'analyse(s) Robot à valider',
      allAnalysesValid: 'Analyses validées',
      addCsvShort: '+ CSV',
    },
    team: {
      headerTitle: 'Dossier 2 · Ateliers Individuels (Tâches, Envoi CSV, Courbes & Slides)',
      askBotMember: 'Demander au Bot pour',
      puzzlePiece: 'Pièce du Puzzle',
      quests: 'quêtes',
      validateMemberBtn: 'Valider la partie de',
      subTabs: {
        robot_tasks: '1. Ce que le Robot demande',
        add_data: '2. Ajouter des Data (Écrit / CSV)',
        curves_analysis: '3. Mes Courbes & Analyses',
        my_slides: '4. Mes Slides & Textes générés',
      },
      robotNeedsHeading: 'Tâches & données manquantes détectées par le Robot pour',
      robotAutoDoneHeading: 'Déjà traité automatiquement par le Robot :',
      uploadCsvTitle: 'Envoyer des données directement au Robot (CSV ou texte)',
      uploadCsvDesc:
        'Importez un fichier .csv ou collez des lignes (Année, Valeur). Le Robot recalcule vos courbes, met à jour vos slides et enrichit le mémoire.',
      datasetNameLabel: 'Nom de la série / fichier',
      unitLabel: 'Unité (ex: M$, deals, $/oz)',
      modeLabel: 'Comment le Robot doit-il utiliser ces chiffres ?',
      modeSupplemental: 'Nouvelle série dans mon dossier + nouvelle courbe & slide perso',
      modeGold: 'Corriger / compléter le Prix de l’Or officiel (2007–2025)',
      modeMa: 'Enrichir les deals M&A sortants (corrélation avec l’Or)',
      pastePlaceholder: 'Exemple :\n2018, 420.5\n2019, 515.0\n2020, 610.2\n2021, 580.4',
      importFileLabel: 'Importer un fichier CSV',
      loadExampleBtn: 'Charger un exemple',
      saveDatasetBtn: 'Envoyer au Robot & Recalculer',
      writeNoteTitle: 'Ajouter un texte ou une remarque écrite à intégrer dans mon dossier',
      noteTitleLabel: 'Titre de la note / trouvaille',
      noteBodyLabel: 'Texte à retenir dans le mémoire & les slides',
      saveNoteBtn: 'Enregistrer dans le mémoire',
      myDataTitle: 'Données et notes ajoutées dans ce dossier',
      noCustomData: 'Aucune donnée manuelle ajoutée pour le moment. Utilisez le formulaire ci-dessus si vous avez un CSV ou une remarque.',
      slidesPreviewTitle: 'Aperçu en direct de tes Slides PowerPoint',
      slidesPreviewDesc: 'Ces slides incluent tes données officielles ET tout ce que tu viens d’ajouter ci-dessus.',
      downloadMemberPptBtn: 'Télécharger le PowerPoint avec mes slides (.pptx)',
      curvesTitle: 'Toutes les courbes et calculs de ta partie',
      curvesDesc: 'Mise à jour instantanée à chaque modification ou ajout de CSV.',
      recalcLiveTitle: 'Recalcul automatique du Robot en direct',
      recalcLiveDesc: 'Courbes, analyses statistiques, chapitres Word et slides personnelles recalculés instantanément.',
      viewCurvesBtn: 'Voir mes courbes',
      viewSlidesBtn: 'Voir mes slides',
      botAnalysisHeading: 'Analyses du Robot à vérifier & valider',
      botAnalysisSub: 'À chaque donnée ajoutée, le Robot recalcule son analyse ici : vérifiez les chiffres puis cliquez sur Valider.',
      validateAnalysisBtn: 'Valider cette analyse du Robot',
      analysisValidatedBadge: 'Analyse validée',
      analysisPendingBadge: 'À vérifier & valider',
      recheckAnalysisBtn: 'Réouvrir vérification',
      coreAnalysisTitle: 'Analyse principale calculée par le Robot pour',
    },
    alarms: {
      title: 'Dossier 3 · Alertes, Pièges & Ce qui bloque le Robot',
      sub: 'Chaque alerte explique pourquoi le Robot a besoin d’une vérification humaine ou de données supplémentaires.',
      critical: 'Rouges',
      warning: 'Oranges',
      resolved: 'Vérifiées',
      all: 'Tout voir',
      active: 'À traiter',
      verifyBtn: 'Marquer vérifié',
      reopenBtn: 'Réouvrir',
      notePlaceholder: 'Écrire une note pour l’équipe...',
    },
    datalab: {
      title: 'Dossier 4 · Tableaux Excel Prêts (2007–2025)',
      sub: 'Onglets 1–2 : OnO (OFDI G7) · Onglets 3–4 : Mia (Macro FRED, FX & Or).',
      copyCountry: 'Copier pour Excel',
      downloadMaster: 'Télécharger Excel/CSV complet',
      tabs: {
        master: '1. Chiffres par pays (OnO · P1)',
        wb_vs_oecd: '2. Banque mondiale vs OCDE (OnO · P1)',
        macro: '3. Taux & Changes FRED (Mia · P4)',
        gold_editor: '4. Prix de l’Or (Mia · P4)',
      },
    },
    econometrics: {
      title: 'Dossier 5 · Toutes les Courbes & Calculs en Direct',
      sub: 'Observez l’avancement complet des 7 pays G7 ou inspectez chaque test statistique.',
      tabs: {
        all_charts: '1. Toutes les Courbes G7 (Direct)',
        country: '2. Détail d’un pays',
        g7_compare: '3. Tableau des 7 pays',
        code_export: '4. Code Python & EViews',
      },
      allChartsBanner: 'Vue temps réel : les 7 courbes G7 avec verdicts instantanés.',
      openDetail: 'Ouvrir détail',
    },
    extensions: {
      title: 'Dossier 6 · Mines vs Usines (Luca · P2) & M&A (Ethan · P3)',
      sub: 'Comparaison sectorielle et volumes de rachats M&A allemands + audit des fichiers écartés.',
      maTitle: 'Rachats d’entreprises (M&A) par l’Allemagne',
      auditTitle: 'Audit M&A & Fichiers Drive écartés',
      exclude2023: 'Enlever 2023 (incomplet)',
    },
    defense: {
      title: 'Dossier 7 · Moteur Auto : PowerPoint (.pptx), Mémoire (.doc) & Oral',
      sub: 'Génère automatiquement le deck complet et le mémoire en intégrant toutes vos données et ajouts.',
      exportLangLabel: 'Langue des fichiers générés',
      exportLangEn: 'Anglais académique (Standard Shandong)',
      exportLangApp: 'Langue actuelle de l’app',
      btnPptx: 'Télécharger PowerPoint (.pptx)',
      btnWord: 'Télécharger Mémoire (.doc)',
      btnAll: 'Tout Générer (PPT + Word + Excel)',
      slidesPlanTitle: 'Plan des Slides générées automatiquement',
      paperFullTitle: 'Mémoire Complet (6 Chapitres avec chiffres réels)',
      copyPaper: 'Copier les 6 chapitres',
      copiedPaper: 'Mémoire copié !',
      juryTitle: 'Questions pièges du Jury & Réponses prêtes',
    },
    bot: {
      title: 'Bot IA · Omnipotent & Cours Finance',
      sub: 'Maîtrise tout le cours de Prof. Chang (Ch.1–18) + contrôle total de l’app',
      welcome:
        'Salut ! Je suis le **Bot IA Omnipotent** et je connais désormais **tout votre cours de Finance (Mishkin Ch. 1, 3, 4, 5, 6, 7, 11, 13, 18)** et les attentes exactes de **Prof. Dongfeng Chang** pour le mémoire et la soutenance du 16. Pose-moi n’importe quelle question sur le cours, les quêtes, ou ordonne-moi de modifier l’app et générer vos fichiers !',
      quickTitle: 'Ordres ou questions rapides :',
      starters: [
        'Explique-moi simplement les quêtes et ce que chacun doit faire',
        'Relie DFII10, BAA10Y, T10Y2Y et FX au cours de Prof. Chang',
        'Valide la quête d’Ethan et génère le PowerPoint (.pptx)',
        'Vérifie si notre mémoire respecte toutes les règles de la prof',
      ],
      placeholder: 'Demande n’importe quoi ou ordonne une action au Robot...',
      send: 'Envoyer',
      thinking: 'Le Robot réfléchit et exécute...',
      actionsApplied: 'Actions appliquées sur l’application :',
    },
  },

  en: {
    appName: 'Gold & G7 Robot',
    botButton: 'Omnipotent AI Bot',
    refreshButton: 'Refresh Data',
    refreshing: 'Updating...',
    uiMode: {
      base: 'Base',
      futuristic: 'Futuristic',
    },
    folders: {
      overview: { num: 'Folder 1', label: 'Team Folders', hint: 'Member-first home' },
      team: { num: 'Folder 2', label: 'Team (4)', hint: 'OnO · Luca · Ethan · Mia' },
      alarms: { num: 'Folder 3', label: 'Alarms', hint: 'Human checks needed' },
      datalab: { num: 'Folder 4', label: 'Excel G7', hint: 'OnO (P1) & Mia (P4)' },
      econometrics: { num: 'Folder 5', label: 'Charts (7)', hint: 'Live ARDL & Curves' },
      extensions: { num: 'Folder 6', label: 'Mining & M&A', hint: 'Luca (P2) & Ethan (P3)' },
      defense: { num: 'Folder 7', label: 'PPT & Paper', hint: 'Auto Builder' },
      quality: { num: 'Folder 8', label: 'Quality Check', hint: 'AI Proofreading' },
      my_data: { num: 'Folder 9', label: 'Import & My Data', hint: 'CSV / Excel & AI' },
    },
    roster: {
      ono: {
        name: 'OnO',
        part: 'Part 1 · G7 OFDI Flows',
        scope: 'Annual OFDI flows & nominal GDP for all 7 G7 countries (2007–2025).',
        action: 'Open G7 Tables',
      },
      luca: {
        name: 'Luca',
        part: 'Part 2 · Sectoral Mining/Mfg',
        scope: 'Mining & Quarrying vs. Manufacturing (CAN, USA, JPN) + German confidentiality audit.',
        action: 'Open Sectors',
      },
      ethan: {
        name: 'Ethan',
        part: 'Part 3 · M&A & Firms',
        scope: 'German outbound M&A (2008–2022) + Barrick EDGAR / Agnico / Japan M&A audit.',
        action: 'Open M&A Audit',
      },
      via: {
        name: 'Mia',
        part: 'Part 4 · Macro & Gold Series',
        scope: 'DFII10, BAA10Y, T10Y2Y, DTWEXBGS, standardized FX & annual Gold price.',
        action: 'Open Macro & Gold',
      },
      groupe: {
        name: 'Team',
        part: 'Final · Synthesis & Oral',
        scope: 'All 7 country ARDL models, 6-chapter Word paper, PowerPoint deck & Shandong defense.',
        action: 'Open G7 Curves',
      },
    },
    home: {
      robotBadge: 'Autonomous Robot Engine · Puzzle',
      heroTitle: 'The Robot runs the analysis, curves, text, and PowerPoint automatically',
      heroDesc:
        'Whenever the Robot cannot verify or guess missing data on its own, it turns it into a clear quest inside the right team member’s folder with direct CSV/text upload.',
      btnPptx: 'PowerPoint (.pptx)',
      btnWord: 'Word Paper (.doc)',
      btnAll: 'Assemble & Download All',
      questsLocked: 'quests locked',
      puzzleDone: 'PUZZLE COMPLETE — ALL DOCUMENTS ARE READY!',
      puzzleHint: 'Each quest is a quick human checkpoint inside a member folder: review or upload CSV if needed, then click Lock',
      robotDidTitle: 'Already automated by the Robot:',
      robotNeedsTitle: 'Waiting on team verification or missing data:',
      openMemberFolder: 'Open folder',
      validateBtn: 'Lock',
      lockedBadge: 'LOCKED',
      validateAllBtn: 'Validate All (100%)',
      openFolderHeading: 'Open a Folder',
      openFolderSub: 'Watch data, curves, slides, and alarms update live across every step.',
      settingsHeading: '3 Robot Engine Settings (also controllable via AI Bot)',
      settingsSub: 'Every change immediately recalculates all 7 charts, text, and PowerPoint slides.',
      tasksHeading: 'All Quests by Team Member',
      tasksSub: 'The Robot assigns tasks whenever data is missing or requires human confirmation.',
      addTaskBtn: 'Add Task',
      searchPlaceholder: 'Search tasks...',
      importCsvBtn: 'Import CSV',
      fixHereBtn: 'Fix Here',
      exportEnglishNote: 'Word/PPT exports in Academic English for Shandong',
      shuffleOrphansBtn: 'Randomly Assign Gaps',
      randomlyAssignedBadge: 'Randomly assigned',
      memberFoldersTitle: '1. Each Member’s Folder (Primary Workspace)',
      memberFoldersSub:
        'Each student reviews their data, uploads CSV/notes, and validates the Robot’s analyses. Everything else in the app updates automatically from here.',
      downstreamTitle: '2. Automatically Built from Your Member Folders',
      downstreamArrow: 'Your folders automatically feed all G7 curves, the Word Paper (.doc), and PowerPoint (.pptx)',
      pendingAnalysesLabel: 'Robot analysis to validate',
      allAnalysesValid: 'Analyses validated',
      addCsvShort: '+ CSV',
    },
    team: {
      headerTitle: 'Folder 2 · Member Workspaces (Quests, CSV Upload, Live Curves & Slides)',
      askBotMember: 'Ask AI about',
      puzzlePiece: 'Puzzle Piece',
      quests: 'quests',
      validateMemberBtn: 'Validate quest for',
      subTabs: {
        robot_tasks: '1. What the Robot Needs',
        add_data: '2. Add Data (Text / CSV)',
        curves_analysis: '3. My Curves & Analysis',
        my_slides: '4. My Auto-Built Slides & Text',
      },
      robotNeedsHeading: 'Missing data & human checks assigned by the Robot to',
      robotAutoDoneHeading: 'Already completed automatically by the Robot:',
      uploadCsvTitle: 'Send data directly to the Robot (CSV file or typed rows)',
      uploadCsvDesc:
        'Upload a .csv file or paste Year, Value rows. The Robot instantly plots your curve, updates your slides, and enriches the paper.',
      datasetNameLabel: 'Series / Dataset Name',
      unitLabel: 'Unit (e.g., $M, deals, $/oz)',
      modeLabel: 'How should the Robot use this data?',
      modeSupplemental: 'New series in my workspace + personal curve & slide',
      modeGold: 'Override / update official Gold Price (2007–2025)',
      modeMa: 'Enrich outbound M&A deals (correlation with Gold)',
      pastePlaceholder: 'Example:\n2018, 420.5\n2019, 515.0\n2020, 610.2\n2021, 580.4',
      importFileLabel: 'Upload CSV File',
      loadExampleBtn: 'Load Example',
      saveDatasetBtn: 'Send to Robot & Recalculate',
      writeNoteTitle: 'Write an analytical note or finding for your section',
      noteTitleLabel: 'Note / Finding Title',
      noteBodyLabel: 'Text to include in paper & slides',
      saveNoteBtn: 'Save to Paper',
      myDataTitle: 'Custom datasets & notes saved in this folder',
      noCustomData: 'No custom data added yet. Use the form above to enrich this member’s section.',
      slidesPreviewTitle: 'Live Preview of Your PowerPoint Slides',
      slidesPreviewDesc: 'Built dynamically from official data plus any CSV or written notes you added.',
      downloadMemberPptBtn: 'Download Full PowerPoint with My Slides (.pptx)',
      curvesTitle: 'All Curves & Live Computations for This Part',
      curvesDesc: 'Updates immediately whenever settings or custom CSV datasets change.',
      recalcLiveTitle: 'Instant Robot Auto-Recalculation',
      recalcLiveDesc: 'Member curves, statistics, paper text, and slides updated automatically.',
      viewCurvesBtn: 'Open My Curves',
      viewSlidesBtn: 'Open My Slides',
      botAnalysisHeading: 'Robot Analyses to Verify & Validate',
      botAnalysisSub: 'Each time you add data, the Robot recomputes its analysis here: inspect the figures and click Validate.',
      validateAnalysisBtn: 'Validate This Robot Analysis',
      analysisValidatedBadge: 'Analysis Validated',
      analysisPendingBadge: 'Pending Validation',
      recheckAnalysisBtn: 'Reopen Check',
      coreAnalysisTitle: 'Core Robot Analysis Calculated for',
    },
    alarms: {
      title: 'Folder 3 · Alarms, Traps & Missing Information',
      sub: 'Explains every gap or statistical risk that triggers a member quest.',
      critical: 'Critical',
      warning: 'Warnings',
      resolved: 'Verified',
      all: 'All',
      active: 'Active',
      verifyBtn: 'Mark verified',
      reopenBtn: 'Reopen',
      notePlaceholder: 'Write a team note...',
    },
    datalab: {
      title: 'Folder 4 · Ready-to-Use Excel Tables (2007–2025)',
      sub: 'Tabs 1–2: OnO (G7 OFDI) · Tabs 3–4: Mia (FRED Macro, FX & Gold).',
      copyCountry: 'Copy for Excel',
      downloadMaster: 'Download Master CSV',
      tabs: {
        master: '1. Country Tables (OnO · P1)',
        wb_vs_oecd: '2. World Bank vs OECD (OnO · P1)',
        macro: '3. FRED Rates & FX (Mia · P4)',
        gold_editor: '4. Gold Price Editor (Mia · P4)',
      },
    },
    econometrics: {
      title: 'Folder 5 · All Live Curves & Econometric Computations',
      sub: 'Monitor all 7 G7 curves at once or inspect full ARDL, Toda-Yamamoto & diagnostic tables.',
      tabs: {
        all_charts: '1. All 7 G7 Curves (Live)',
        country: '2. Country Deep Dive',
        g7_compare: '3. G7 Comparison Table',
        code_export: '4. Python Colab & EViews',
      },
      allChartsBanner: 'Live view: all 7 G7 curves with instant statistical verdicts.',
      openDetail: 'Open detail',
    },
    extensions: {
      title: 'Folder 6 · Mining vs Mfg (Luca · P2) & M&A (Ethan · P3)',
      sub: 'Sectoral comparison, German outbound M&A trends & excluded Drive file audit.',
      maTitle: 'German Outbound Cross-Border M&A',
      auditTitle: 'M&A & Drive Audit (Excluded Files)',
      exclude2023: 'Exclude 2023 (partial Aug)',
    },
    defense: {
      title: 'Folder 7 · Auto Builder: PowerPoint (.pptx), Paper (.doc) & Oral',
      sub: 'Generates the complete presentation and 6-chapter paper from your live numbers and member additions.',
      exportLangLabel: 'Document Export Language',
      exportLangEn: 'Academic English (Shandong Standard)',
      exportLangApp: 'Current App Language',
      btnPptx: 'Download PowerPoint (.pptx)',
      btnWord: 'Download Full Paper (.doc)',
      btnAll: 'Generate All (PPT + Word + Excel)',
      slidesPlanTitle: 'Auto-Generated Slide Deck Plan',
      paperFullTitle: 'Full 6-Chapter Paper (Live Numbers)',
      copyPaper: 'Copy All 6 Chapters',
      copiedPaper: 'Paper Copied!',
      juryTitle: 'Jury Defense Q&A',
    },
    bot: {
      title: 'AI Bot · Omnipotent & Course Expert',
      sub: 'Full Finance syllabus mastery (Prof. Chang Ch.1–18) + total app control',
      welcome:
        'Hi! I am your **Omnipotent AI Bot**, now fully trained on your **Finance course (Mishkin Ch. 1, 3, 4, 5, 6, 7, 11, 13, 18)** and **Prof. Dongfeng Chang’s exact term paper & defense rules**. Ask me anything about the course, quests, or command me to update data and build your exports!',
      quickTitle: 'Quick commands or questions:',
      starters: [
        'Explain our quests simply and what each member must do',
        'Connect DFII10, BAA10Y, T10Y2Y & FX to Prof. Chang’s lectures',
        'Check if our paper meets every Shandong rubric requirement',
        'Lock Ethan’s quest and generate the PowerPoint (.pptx)',
      ],
      placeholder: 'Ask anything or give the Robot a command...',
      send: 'Send',
      thinking: 'Robot is thinking & executing...',
      actionsApplied: 'Actions executed in the app:',
    },
  },

  zh: {
    appName: '黄金与G7智能机器人',
    botButton: '全能 AI 机器人',
    refreshButton: '刷新数据',
    refreshing: '更新中...',
    uiMode: {
      base: '基础版',
      futuristic: '未来版',
    },
    folders: {
      overview: { num: '文件夹 1', label: '成员文件夹', hint: '从个人文件夹出发' },
      team: { num: '文件夹 2', label: '成员专区 (4)', hint: 'OnO · Luca · Ethan · Mia' },
      alarms: { num: '文件夹 3', label: '警报检查', hint: '缺失与风险提示' },
      datalab: { num: '文件夹 4', label: 'Excel 数据表', hint: 'OnO (P1) & Mia (P4)' },
      econometrics: { num: '文件夹 5', label: '全部曲线 (7)', hint: '实时 ARDL 与图表' },
      extensions: { num: '文件夹 6', label: '矿业与并购', hint: 'Luca (P2) & Ethan (P3)' },
      defense: { num: '文件夹 7', label: 'PPT 与论文', hint: '一键自动生成' },
      quality: { num: '文件夹 8', label: '质量核查', hint: 'AI 审校与答辩检查' },
      my_data: { num: '文件夹 9', label: '导入与我的数据', hint: 'CSV / Excel 与 AI' },
    },
    roster: {
      ono: {
        name: 'OnO',
        part: '第1部分 · G7年度OFDI流量',
        scope: 'G7七国（美/加/英/法/德/意/日）2007–2025年度OFDI流量与名义GDP。',
        action: '查看G7表格',
      },
      luca: {
        name: 'Luca',
        part: '第2部分 · 行业采矿vs制造',
        scope: '采矿业与制造业OFDI对比（加/美/日）及德国保密缺口核查。',
        action: '查看行业对比',
      },
      ethan: {
        name: 'Ethan',
        part: '第3部分 · 企业与跨国并购',
        scope: '德国对外并购（2008–2022）及Barrick/Agnico/日本并购文件审计。',
        action: '查看并购审计',
      },
      via: {
        name: 'Mia',
        part: '第4部分 · 宏观金融与金价',
        scope: 'DFII10实际利率、BAA10Y利差、标准化汇率与年度黄金价格。',
        action: '查看宏观与金价',
      },
      groupe: {
        name: '全组成员',
        part: '总合 · ARDL模型与答辩',
        scope: '七国ARDL/格兰杰检验、六章英文论文、PPT演示文稿与山东大学答辩。',
        action: '查看全部曲线',
      },
    },
    home: {
      robotBadge: '自动机器人引擎 · 拼图模式',
      heroTitle: '机器人自动完成计量计算、曲线绘制、论文撰写与PPT制作',
      heroDesc:
        '凡是机器人无法单独确认的缺失数据或人工核查，会自动分配为对应成员文件夹中的清晰任务，并支持直接上传CSV或输入文本补充。',
      btnPptx: '下载 PowerPoint (.pptx)',
      btnWord: '下载论文全文 (.doc)',
      btnAll: '一键打包生成全部文档',
      questsLocked: '项任务已锁定',
      puzzleDone: '拼图全部完成 — 所有报告文档已就绪！',
      puzzleHint: '每项任务只是成员文件夹中的一个人工核查点：核对或补充CSV后点击“确认完成”即可解锁全局文档',
      robotDidTitle: '机器人已自动完成的分析与计算：',
      robotNeedsTitle: '需要人工核查或补充的数据任务：',
      openMemberFolder: '打开ta的文件夹',
      validateBtn: '确认完成',
      lockedBadge: '已锁定',
      validateAllBtn: '一键全部确认 (100%)',
      openFolderHeading: '打开工作文件夹',
      openFolderSub: '每个文件夹都会随着数据补充实时更新曲线、幻灯片与警报。',
      settingsHeading: '机器人引擎3项核心设置（也可通过AI机器人直接修改）',
      settingsSub: '每次切换都会实时重算全部7张曲线图、论文内容与PPT幻灯片。',
      tasksHeading: '按成员分配的全部任务清单',
      tasksSub: '当数据缺失或存在统计口径差异时，机器人会自动生成对应成员任务。',
      addTaskBtn: '添加任务',
      searchPlaceholder: '搜索任务...',
      importCsvBtn: '导入 CSV',
      fixHereBtn: '在此修正',
      exportEnglishNote: 'PPT/Word 默认导出山东大学学术英文版',
      shuffleOrphansBtn: '随机分配缺失数据',
      randomlyAssignedBadge: '随机分配',
      memberFoldersTitle: '1. 每位成员的专属文件夹（核心工作入口）',
      memberFoldersSub:
        '每位同学先在自己的文件夹中补充CSV/文字并核对确认机器人的分析，全站的曲线、论文与PPT都由此自动汇总生成。',
      downstreamTitle: '2. 由个人文件夹自动汇总驱动的全站引擎',
      downstreamArrow: '各成员文件夹实时汇总生成 G7 计量曲线、英文论文 (.doc) 与答辩 PPT (.pptx)',
      pendingAnalysesLabel: '项机器人分析待确认',
      allAnalysesValid: '分析已全部确认',
      addCsvShort: '+ CSV',
    },
    team: {
      headerTitle: '文件夹 2 · 成员独立工作区（任务、CSV上传、个人曲线与幻灯片）',
      askBotMember: '向AI提问关于',
      puzzlePiece: '拼图碎片进度',
      quests: '项任务',
      validateMemberBtn: '一键确认完成：',
      subTabs: {
        robot_tasks: '1. 机器人分配的核查任务',
        add_data: '2. 上传CSV或输入文字数据',
        curves_analysis: '3. 我的数据分析与曲线',
        my_slides: '4. 我的自动生成PPT页面与文稿',
      },
      robotNeedsHeading: '机器人检测到的缺失数据或需人工确认事项：',
      robotAutoDoneHeading: '机器人已自动处理完成的项目：',
      uploadCsvTitle: '直接向机器人发送数据（上传CSV或手动输入）',
      uploadCsvDesc:
        '上传 .csv 文件或粘贴“年份, 数值”行。机器人将立即重绘曲线、更新你的专属幻灯片并写入论文。',
      datasetNameLabel: '数据序列 / 文件名称',
      unitLabel: '单位（如：百万美元、笔数、美元/盎司）',
      modeLabel: '机器人如何使用这组数据？',
      modeSupplemental: '作为新序列加入我的文件夹，并生成专属曲线与幻灯片',
      modeGold: '覆盖/更新官方年度黄金价格（2007–2025）',
      modeMa: '补充跨国并购数据（自动计算与金价相关性）',
      pastePlaceholder: '示例：\n2018, 420.5\n2019, 515.0\n2020, 610.2\n2021, 580.4',
      importFileLabel: '选择 CSV 文件导入',
      loadExampleBtn: '填入示例数据',
      saveDatasetBtn: '发送给机器人并立即重算',
      writeNoteTitle: '添加文字结论或补充说明（自动写入论文与PPT）',
      noteTitleLabel: '备注/发现标题',
      noteBodyLabel: '要写入论文与幻灯片的文字内容',
      saveNoteBtn: '保存到论文与幻灯片',
      myDataTitle: '本文件夹已添加的自定义数据与文字记录',
      noCustomData: '暂未添加自定义数据。如有新CSV或文字结论，请在上方直接提交。',
      slidesPreviewTitle: '你的专属 PowerPoint 幻灯片实时预览',
      slidesPreviewDesc: '基于官方数据以及你刚补充的CSV/文字自动排版生成。',
      downloadMemberPptBtn: '下载包含我更新内容的完整 PPT (.pptx)',
      curvesTitle: '本部分实时统计曲线与检验结果',
      curvesDesc: '修改设置或上传新CSV后立即自动刷新。',
      recalcLiveTitle: '机器人实时自动重算引擎',
      recalcLiveDesc: '曲线、统计相关性、论文文本与专属幻灯片已自动同步刷新。',
      viewCurvesBtn: '查看我的曲线',
      viewSlidesBtn: '查看我的幻灯片',
      botAnalysisHeading: '需人工核对并确认的机器人分析结果',
      botAnalysisSub: '每次添加新数据后，机器人都会在此重算分析：请核查结果并点击确认。',
      validateAnalysisBtn: '确认该项机器人分析',
      analysisValidatedBadge: '分析已确认',
      analysisPendingBadge: '待人工核查确认',
      recheckAnalysisBtn: '重新核查',
      coreAnalysisTitle: '机器人为该成员自动计算的核心分析：',
    },
    alarms: {
      title: '文件夹 3 · 警报、口径陷阱与机器人阻断点',
      sub: '说明机器人为何需要人工核对或补充缺失数据。',
      critical: '严重红警',
      warning: '注意黄警',
      resolved: '已核查',
      all: '全部',
      active: '待处理',
      verifyBtn: '标记为已核查',
      reopenBtn: '重新打开',
      notePlaceholder: '给团队写一条核查备注...',
    },
    datalab: {
      title: '文件夹 4 · 即用型 Excel 数据总表 (2007–2025)',
      sub: '标签1–2：OnO (G7 OFDI) · 标签3–4：Mia (FRED宏观、汇率与黄金)。',
      copyCountry: '复制当前国家到Excel',
      downloadMaster: '下载完整 Excel/CSV 总表',
      tabs: {
        master: '1. 各国数据表 (OnO · P1)',
        wb_vs_oecd: '2. 世界银行 vs OECD 对比 (OnO · P1)',
        macro: '3. FRED利率与汇率 (Mia · P4)',
        gold_editor: '4. 黄金价格编辑器 (Mia · P4)',
      },
    },
    econometrics: {
      title: '文件夹 5 · 全部G7曲线与计量模型实时面板',
      sub: '同时查看G7七国实时走势，或深入单国ARDL、Toda-Yamamoto与诊断检验。',
      tabs: {
        all_charts: '1. 全部7国曲线总览（实时）',
        country: '2. 单国详细检验',
        g7_compare: '3. G7七国横向对比表',
        code_export: '4. Python Colab 与 EViews',
      },
      allChartsBanner: '实时总览：G7七国曲线及格兰杰/Bounds即时结论。',
      openDetail: '查看详情',
    },
    extensions: {
      title: '文件夹 6 · 行业对比 (Luca · P2) 与跨国并购 (Ethan · P3)',
      sub: '采矿业vs制造业OFDI、德国对外并购趋势及无效文件审计。',
      maTitle: '德国对外跨国并购 (M&A)',
      auditTitle: '并购文件与网盘无效数据审计',
      exclude2023: '剔除2023年（仅至8月不完整）',
    },
    defense: {
      title: '文件夹 7 · 自动生成引擎：PPT (.pptx)、论文全文 (.doc) 与答辩',
      sub: '结合真实计量结果与各成员补充的CSV/文字，自动生成全套文档。',
      exportLangLabel: '生成文档语言',
      exportLangEn: '学术英文（山东大学论文标准）',
      exportLangApp: '跟随当前界面语言',
      btnPptx: '下载 PowerPoint (.pptx)',
      btnWord: '下载完整论文 (.doc)',
      btnAll: '一键生成全部文件 (PPT + Word + Excel)',
      slidesPlanTitle: '自动生成的幻灯片结构预览',
      paperFullTitle: '完整六章论文草稿（含实时计算数据）',
      copyPaper: '复制全部六章正文',
      copiedPaper: '已复制全文！',
      juryTitle: '答辩评委常见问题与高分回答',
    },
    bot: {
      title: 'AI 机器人 · 全知全能与金融课程专家',
      sub: '完整掌握常东风教授金融学课程（第1–18章）+ 全站无限制操控',
      welcome:
        '你好！我是本项目的**全能 AI 机器人**，现已完整载入**常东风教授《货币银行与金融市场》（第1、3、4、5、6、7、11、13、18章）全部课程与期末论文/英文答辩评分要求**。欢迎随时提问课程公式、任务分工，或命令我修改数据并导出 PPT/Word！',
      quickTitle: '快捷指令或提问：',
      starters: [
        '通俗解释每个人的“任务（拼图）”具体要做什么',
        '把 DFII10、BAA10Y、T10Y2Y 和汇率对应到金融学课程章节',
        '对照常东风教授要求检查我们的论文和16号答辩规范',
        '一键确认Ethan的任务并生成PowerPoint (.pptx)',
      ],
      placeholder: '输入任何问题，或直接命令机器人修改/生成文档...',
      send: '发送',
      thinking: '机器人正在分析并执行操作...',
      actionsApplied: '已在应用中自动执行：',
    },
  },
};
