// Strings of the productions board, the "New production" dialog and the production detail page.
import { defineMessages } from '../../i18n';
import type { FileNameProblem } from './productionFiles';
import type { OtherReason } from './board';

interface ProductionMessages {
  // board
  boardLabel: string;
  format: string;
  statusFilter: string;
  newProduction: string;
  other: string;
  otherHint: string;
  otherReasons: Record<OtherReason, string>;
  columnCount: (n: number) => string;
  emptyColumn: string;
  emptyTitle: string;
  emptyText: string;
  firstProduction: string;
  noneMatch: string;
  awaitingApproval: string;
  due: (date: string) => string;
  overdue: (date: string) => string;
  progress: (passed: number, total: number) => string;
  progressLabel: string;
  noFormatsTitle: string;
  noFormatsText: string;
  openSetup: string;
  // new production dialog
  dialogTitle: string;
  title: string;
  titlePlaceholder: string;
  titleRequired: string;
  summary: string;
  summaryHint: string;
  dueDate: string;
  folderHint: (id: string) => string;
  create: string;
  createFailed: (error: string) => string;
  created: (title: string) => string;
  // detail: header
  backToBoard: string;
  notFoundTitle: string;
  notFoundText: (id: string) => string;
  unreadableTitle: string;
  unreadableText: string;
  editTitle: string;
  titleLabel: string;
  summaryPlaceholder: string;
  status: string;
  published: string;
  formatLabel: string;
  unknownFormat: (id: string) => string;
  deleteProduction: string;
  deleteTitle: (title: string) => string;
  deleteText: string;
  deleted: string;
  deleteFailed: (error: string) => string;
  // detail: next action
  nextLabel: string;
  next: {
    start: (stage: string) => string;
    continue: (stage: string) => string;
    awaitApproval: (stage: string) => string;
    blocked: (stage: string) => string;
    advance: (stage: string, next: string) => string;
    finish: (stage: string) => string;
    done: string;
    paused: string;
    noStages: string;
  };
  uncheckedCount: (n: number) => string;
  startNext: (stage: string) => string;
  markProductionDone: string;
  // detail: stages
  pipeline: string;
  stageNumber: (n: number, total: number) => string;
  needsApproval: string;
  current: string;
  showStage: (stage: string) => string;
  hideStage: (stage: string) => string;
  playbook: (name: string) => string;
  checklist: string;
  checkLabel: (text: string) => string;
  note: string;
  notePlaceholder: string;
  waitingFor: (stage: string) => string;
  actions: {
    start: string;
    finish: string;
    requestApproval: string;
    approve: string;
    backToWork: string;
    skip: string;
    reopen: string;
  };
  stageActions: (stage: string) => string;
  approveTitle: (stage: string) => string;
  approveText: (stage: string) => string;
  approveConfirm: (stage: string) => string;
  approved: (stage: string) => string;
  approvedAt: (date: string) => string;
  // detail: artefacts
  artifacts: string;
  artifactTabs: string;
  noArtifacts: string;
  notCreated: string;
  stageOf: (stage: string) => string;
  addFile: string;
  fileName: string;
  fileNameHint: string;
  fileProblems: Record<FileNameProblem, string>;
  deleteFile: (file: string) => string;
  deleteFileTitle: (file: string) => string;
  deleteFileText: string;
  fileDeleted: (file: string) => string;
  // detail: deliverables
  deliverables: string;
  noDeliverables: string;
  deliverableDone: (name: string) => string;
  url: string;
  urlInvalid: string;
  noteLabel: string;
  openUrl: (name: string) => string;
  // detail: assets
  assets: string;
  assetsHint: string;
  noAssets: string;
  addAsset: string;
  editAsset: (label: string) => string;
  removeAsset: (label: string) => string;
  assetKind: string;
  assetKindPlaceholder: string;
  assetLabel: string;
  assetUri: string;
  assetUriHint: string;
  assetSize: string;
  assetSizePlaceholder: string;
  assetNote: string;
  uriRequired: string;
  save: string;
  cancel: string;
  // detail: links
  links: string;
  noLinks: string;
  linkLabel: string;
  linkUrl: string;
  addLink: string;
  removeLink: (label: string) => string;
  // detail: sets
  sets: string;
  visualSet: string;
  noVisual: string;
  characterSets: string;
  noCharacterSets: string;
  noVisualSets: string;
  missingSet: (id: string) => string;
  // detail: log
  activity: string;
  noActivity: string;
  addNote: string;
  addNoteLabel: string;
  addNotePlaceholder: string;
  byUser: string;
  byAgent: string;
  // added in the fix round
  invalidName: string;
  invalidNameHint: (id: string) => string;
  checksDone: (done: number, total: number) => string;
  stageNow: (stage: string, state: string) => string;
  moreFiles: string;
  moreFilesHint: string;
  images: string;
  imagesHint: string;
  noImages: string;
  imageMissing: (file: string) => string;
  copyLocator: (label: string) => string;
}

export const productionMessages = defineMessages<ProductionMessages>({
  tr: {
    boardLabel: 'Üretim panosu',
    format: 'Format',
    statusFilter: 'Durum filtresi',
    newProduction: 'Yeni üretim',
    other: 'Diğer',
    otherHint: 'Formatı ya da aşaması tanınmayan üretimler burada durur.',
    otherReasons: {
      unknown_format: 'Bilinmeyen format',
      unknown_stage: 'Bilinmeyen aşama',
      unreadable: 'production.json okunamadı',
    },
    columnCount: (n) => `${n} üretim`,
    emptyColumn: 'Bu aşamada üretim yok.',
    emptyTitle: 'Henüz üretim yok',
    emptyText: 'Bir üretim, seçtiğin formatın aşamalarından tek tek geçer. İlkini başlat.',
    firstProduction: 'İlk üretimi başlat',
    noneMatch: 'Seçili durumlarda üretim yok.',
    awaitingApproval: 'Onay bekliyor',
    due: (date) => `Hedef: ${date}`,
    overdue: (date) => `Gecikti: ${date}`,
    progress: (passed, total) => `${passed}/${total} aşama`,
    progressLabel: 'Aşama ilerlemesi',
    noFormatsTitle: 'Hiç format yok',
    noFormatsText: 'Üretim başlatmak için Kurulum’da en az bir format tanımla.',
    openSetup: 'Kurulum’u aç',
    dialogTitle: 'Yeni üretim',
    title: 'Başlık',
    titlePlaceholder: 'Örn. Yeni başlayanlar için kamp rehberi',
    titleRequired: 'Bir başlık gir',
    summary: 'Özet',
    summaryHint: 'Konu ve bakış açısı, bir iki cümle. İsteğe bağlı.',
    dueDate: 'Hedef yayın tarihi',
    folderHint: (id) => `Klasör: productions/${id}`,
    create: 'Oluştur',
    createFailed: (error) => `Üretim oluşturulamadı: ${error}`,
    created: (title) => `${title} oluşturuldu`,
    backToBoard: 'Tüm üretimler',
    notFoundTitle: 'Üretim bulunamadı',
    notFoundText: (id) => `"${id}" adında bir üretim yok.`,
    unreadableTitle: 'production.json okunamadı',
    unreadableText: 'Dosya geçerli bir JSON nesnesi değil. Bir metin düzenleyicide düzelt; Studio onun üzerine yazmaz.',
    editTitle: 'Başlığı düzenle',
    titleLabel: 'Başlık',
    summaryPlaceholder: 'Konu ve bakış açısı',
    status: 'Durum',
    published: 'Yayın tarihi',
    formatLabel: 'Format',
    unknownFormat: (id) => `Bilinmeyen format: ${id}`,
    deleteProduction: 'Üretimi sil',
    deleteTitle: (title) => `${title} silinsin mi?`,
    deleteText:
      'Üretim klasörü içindeki tüm dosyalarla birlikte silinir. Bağlantısı verilen dış dosyalara dokunulmaz. Yayınlayana kadar geri alabilirsin.',
    deleted: 'Üretim silindi',
    deleteFailed: (error) => `Silinemedi: ${error}`,
    nextLabel: 'Sıradaki adım',
    next: {
      start: (stage) => `${stage} aşamasına başla.`,
      continue: (stage) => `${stage} aşaması sürüyor.`,
      awaitApproval: (stage) => `${stage} aşaması senin onayını bekliyor.`,
      blocked: (stage) => `${stage} aşamasının onaylanması bekleniyor; sonraki aşamalar o zamana kadar başlayamaz.`,
      advance: (stage, next) => `${stage} tamam. Sırada ${next} var.`,
      finish: (stage) => `${stage} son aşamaydı. Üretimi bitti olarak işaretleyebilirsin.`,
      done: 'Bu üretim bitti.',
      paused: 'Bu üretim beklemede. Devam etmek için durumunu “Sürüyor” yap.',
      noStages: 'Bu üretimin formatı bulunamadı ya da formatta aşama yok.',
    },
    uncheckedCount: (n) => `${n} kontrol maddesi açık`,
    startNext: (stage) => `${stage} aşamasına başla`,
    markProductionDone: 'Üretimi bitti olarak işaretle',
    pipeline: 'Aşamalar',
    stageNumber: (n, total) => `${n}/${total}`,
    needsApproval: 'Onay gerekir',
    current: 'Şu anki aşama',
    showStage: (stage) => `${stage} ayrıntılarını göster`,
    hideStage: (stage) => `${stage} ayrıntılarını gizle`,
    playbook: (name) => `Yöntem: ${name}`,
    checklist: 'Kontrol listesi',
    checkLabel: (text) => text,
    note: 'Not',
    notePlaceholder: 'Bu aşamayla ilgili bir not',
    waitingFor: (stage) => `${stage} onayı bekleniyor`,
    actions: {
      start: 'Başla',
      finish: 'Bitir',
      requestApproval: 'Onaya gönder',
      approve: 'Onayla',
      backToWork: 'Düzeltmeye geri al',
      skip: 'Atla',
      reopen: 'Yeniden aç',
    },
    stageActions: (stage) => `${stage} işlemleri`,
    approveTitle: (stage) => `${stage} onaylansın mı?`,
    approveText: (stage) =>
      `${stage} aşamasını onaylıyorsun. Bu senin kararın: onaydan sonra sonraki aşamalar başlayabilir ve yapay zekâ yardımcın bu aşamayı bitmiş sayar.`,
    approveConfirm: (stage) => `${stage} aşamasını onayla`,
    approved: (stage) => `${stage} onaylandı`,
    approvedAt: (date) => `Onay: ${date}`,
    artifacts: 'Dosyalar',
    artifactTabs: 'Üretim dosyaları',
    noArtifacts: 'Bu üretimde henüz metin dosyası yok.',
    notCreated: 'henüz yok',
    stageOf: (stage) => `Aşama: ${stage}`,
    addFile: 'Dosya ekle',
    fileName: 'Dosya adı',
    fileNameHint: 'Örn. notes.md ya da captions.srt. Yalnızca metin dosyaları.',
    fileProblems: {
      required: 'Bir dosya adı gir',
      invalid: 'Yalnızca harf, rakam, nokta, tire ve alt çizgi kullan',
      type: 'Bu dosya türü burada tutulamaz; .md, .txt, .srt gibi bir metin dosyası seç',
      reserved: 'production.json üretimin kendi dosyası',
      exists: 'Bu adda bir dosya zaten var',
    },
    deleteFile: (file) => `${file} dosyasını sil`,
    deleteFileTitle: (file) => `${file} silinsin mi?`,
    deleteFileText: 'Dosya üretim klasöründen silinir. Yayınlayana kadar geri alabilirsin.',
    fileDeleted: (file) => `${file} silindi`,
    deliverables: 'Teslimler',
    noDeliverables: 'Bu formatta teslim tanımlı değil.',
    deliverableDone: (name) => `${name} hazır`,
    url: 'Adres',
    urlInvalid: 'http:// ya da https:// ile başlayan bir adres gir',
    noteLabel: 'Not',
    openUrl: (name) => `${name} adresini aç`,
    assets: 'Dış dosyalar',
    assetsHint:
      'Videolar, ses kayıtları ve diğer büyük dosyalar depoda tutulmaz; burada yalnızca bağlantısını ya da yolunu saklarsın.',
    noAssets: 'Henüz dış dosya bağlantısı yok.',
    addAsset: 'Dosya bağla',
    editAsset: (label) => `${label} bağlantısını düzenle`,
    removeAsset: (label) => `${label} bağlantısını kaldır`,
    assetKind: 'Tür',
    assetKindPlaceholder: 'Örn. render, ses, ham görüntü',
    assetLabel: 'Ad',
    assetUri: 'Bağlantı ya da yol',
    assetUriHint: 'Bir https adresi ya da kendi bilgisayarındaki bir yol.',
    assetSize: 'Boyut',
    assetSizePlaceholder: 'Örn. 1,2 GB',
    assetNote: 'Not',
    uriRequired: 'Bir bağlantı ya da yol gir',
    save: 'Kaydet',
    cancel: 'Vazgeç',
    links: 'Bağlantılar',
    noLinks: 'Henüz bağlantı yok.',
    linkLabel: 'Etiket',
    linkUrl: 'Adres',
    addLink: 'Bağlantı ekle',
    removeLink: (label) => `${label} bağlantısını kaldır`,
    sets: 'Setler',
    visualSet: 'Görsel set',
    noVisual: 'Yok',
    characterSets: 'Karakter setleri',
    noCharacterSets: 'Henüz karakter seti yok.',
    noVisualSets: 'Henüz görsel set yok.',
    missingSet: (id) => `${id} (klasör yok)`,
    activity: 'Etkinlik',
    noActivity: 'Henüz kayıt yok.',
    addNote: 'Not ekle',
    addNoteLabel: 'Etkinliğe not ekle',
    addNotePlaceholder: 'Ne oldu, ne karar verildi?',
    byUser: 'Sen',
    byAgent: 'Yapay zekâ',
    invalidName: 'Geçersiz ad',
    invalidNameHint: (id) =>
      `Klasör adı "${id}" Studio kuralına uymuyor (küçük harf, rakam ve tire, en fazla 60 karakter). Yapay zekâ yardımcısı bu üretime adıyla ulaşamaz; klasörü kurala uyan bir adla yeniden adlandır.`,
    checksDone: (done, total) => `${total} kontrolden ${done} tanesi tamam`,
    stageNow: (stage, state) => `${stage}: ${state}`,
    moreFiles: 'Diğer dosyalar',
    moreFilesHint: 'Alt klasörlerdeki ve düzenleyicinin açamadığı dosyalar. Yapay zekâ yardımcısı da buraya dosya ekleyebilir.',
    images: 'Görseller',
    imagesHint: 'Bu üretimin assets klasöründeki görseller.',
    noImages: 'Henüz görsel yok.',
    imageMissing: (file) => `${file} gösterilemiyor`,
    copyLocator: (label) => `${label} yolunu`,
  },
  en: {
    boardLabel: 'Production board',
    format: 'Format',
    statusFilter: 'Status filter',
    newProduction: 'New production',
    other: 'Other',
    otherHint: 'Productions whose format or stage is not recognised are kept here.',
    otherReasons: {
      unknown_format: 'Unknown format',
      unknown_stage: 'Unknown stage',
      unreadable: 'production.json could not be read',
    },
    columnCount: (n) => (n === 1 ? '1 production' : `${n} productions`),
    emptyColumn: 'No productions in this stage.',
    emptyTitle: 'No productions yet',
    emptyText: 'A production moves through the stages of its format one by one. Start your first one.',
    firstProduction: 'Start the first production',
    noneMatch: 'No productions with the selected statuses.',
    awaitingApproval: 'Awaiting approval',
    due: (date) => `Due ${date}`,
    overdue: (date) => `Overdue: ${date}`,
    progress: (passed, total) => `${passed}/${total} stages`,
    progressLabel: 'Stage progress',
    noFormatsTitle: 'No formats',
    noFormatsText: 'Define at least one format in Setup to start a production.',
    openSetup: 'Open Setup',
    dialogTitle: 'New production',
    title: 'Title',
    titlePlaceholder: 'e.g. A beginner’s guide to camping',
    titleRequired: 'Enter a title',
    summary: 'Summary',
    summaryHint: 'Topic and angle in a sentence or two. Optional.',
    dueDate: 'Target publish date',
    folderHint: (id) => `Folder: productions/${id}`,
    create: 'Create',
    createFailed: (error) => `Could not create the production: ${error}`,
    created: (title) => `${title} created`,
    backToBoard: 'All productions',
    notFoundTitle: 'Production not found',
    notFoundText: (id) => `There is no production called "${id}".`,
    unreadableTitle: 'production.json could not be read',
    unreadableText: 'The file is not a valid JSON object. Fix it in a text editor; Studio will not overwrite it.',
    editTitle: 'Edit title',
    titleLabel: 'Title',
    summaryPlaceholder: 'Topic and angle',
    status: 'Status',
    published: 'Published on',
    formatLabel: 'Format',
    unknownFormat: (id) => `Unknown format: ${id}`,
    deleteProduction: 'Delete production',
    deleteTitle: (title) => `Delete ${title}?`,
    deleteText:
      'The production folder is deleted with every file in it. Linked external files are not touched. You can undo this until you publish.',
    deleted: 'Production deleted',
    deleteFailed: (error) => `Could not delete: ${error}`,
    nextLabel: 'Next step',
    next: {
      start: (stage) => `Start ${stage}.`,
      continue: (stage) => `${stage} is in progress.`,
      awaitApproval: (stage) => `${stage} is waiting for your approval.`,
      blocked: (stage) => `Waiting for approval of ${stage}; later stages cannot start until then.`,
      advance: (stage, next) => `${stage} is finished. ${next} is next.`,
      finish: (stage) => `${stage} was the last stage. You can mark the production done.`,
      done: 'This production is done.',
      paused: 'This production is paused. Set its status to Active to continue.',
      noStages: 'This production’s format was not found, or the format has no stages.',
    },
    uncheckedCount: (n) => (n === 1 ? '1 checklist item open' : `${n} checklist items open`),
    startNext: (stage) => `Start ${stage}`,
    markProductionDone: 'Mark production done',
    pipeline: 'Stages',
    stageNumber: (n, total) => `${n} of ${total}`,
    needsApproval: 'Needs approval',
    current: 'Current stage',
    showStage: (stage) => `Show details of ${stage}`,
    hideStage: (stage) => `Hide details of ${stage}`,
    playbook: (name) => `Playbook: ${name}`,
    checklist: 'Checklist',
    checkLabel: (text) => text,
    note: 'Note',
    notePlaceholder: 'A note about this stage',
    waitingFor: (stage) => `Waiting for approval of ${stage}`,
    actions: {
      start: 'Start',
      finish: 'Finish',
      requestApproval: 'Request approval',
      approve: 'Approve',
      backToWork: 'Send back for changes',
      skip: 'Skip',
      reopen: 'Reopen',
    },
    stageActions: (stage) => `Actions for ${stage}`,
    approveTitle: (stage) => `Approve ${stage}?`,
    approveText: (stage) =>
      `You are approving ${stage}. This is your decision: after it, later stages can start and your AI collaborator treats this stage as settled.`,
    approveConfirm: (stage) => `Approve ${stage}`,
    approved: (stage) => `${stage} approved`,
    approvedAt: (date) => `Approved ${date}`,
    artifacts: 'Files',
    artifactTabs: 'Production files',
    noArtifacts: 'This production has no text files yet.',
    notCreated: 'not created yet',
    stageOf: (stage) => `Stage: ${stage}`,
    addFile: 'Add file',
    fileName: 'File name',
    fileNameHint: 'e.g. notes.md or captions.srt. Text files only.',
    fileProblems: {
      required: 'Enter a file name',
      invalid: 'Use only letters, digits, dots, dashes and underscores',
      type: 'This file type cannot be stored here; pick a text file such as .md, .txt or .srt',
      reserved: 'production.json is the production’s own file',
      exists: 'A file with this name already exists',
    },
    deleteFile: (file) => `Delete ${file}`,
    deleteFileTitle: (file) => `Delete ${file}?`,
    deleteFileText: 'The file is deleted from the production folder. You can undo this until you publish.',
    fileDeleted: (file) => `${file} deleted`,
    deliverables: 'Deliverables',
    noDeliverables: 'This format defines no deliverables.',
    deliverableDone: (name) => `${name} is ready`,
    url: 'URL',
    urlInvalid: 'Enter a URL starting with http:// or https://',
    noteLabel: 'Note',
    openUrl: (name) => `Open ${name}`,
    assets: 'External files',
    assetsHint:
      'Videos, audio and other large files are not stored in the repo; you only keep their link or path here.',
    noAssets: 'No external files linked yet.',
    addAsset: 'Link a file',
    editAsset: (label) => `Edit ${label}`,
    removeAsset: (label) => `Remove ${label}`,
    assetKind: 'Kind',
    assetKindPlaceholder: 'e.g. render, voiceover, footage',
    assetLabel: 'Name',
    assetUri: 'Link or path',
    assetUriHint: 'An https URL or a path on your own computer.',
    assetSize: 'Size',
    assetSizePlaceholder: 'e.g. 1.2 GB',
    assetNote: 'Note',
    uriRequired: 'Enter a link or a path',
    save: 'Save',
    cancel: 'Cancel',
    links: 'Links',
    noLinks: 'No links yet.',
    linkLabel: 'Label',
    linkUrl: 'URL',
    addLink: 'Add link',
    removeLink: (label) => `Remove ${label}`,
    sets: 'Sets',
    visualSet: 'Visual set',
    noVisual: 'None',
    characterSets: 'Character sets',
    noCharacterSets: 'No character sets yet.',
    noVisualSets: 'No visual sets yet.',
    missingSet: (id) => `${id} (folder missing)`,
    activity: 'Activity',
    noActivity: 'Nothing logged yet.',
    addNote: 'Add note',
    addNoteLabel: 'Add a note to the activity',
    addNotePlaceholder: 'What happened, what was decided?',
    byUser: 'You',
    byAgent: 'AI',
    invalidName: 'Invalid name',
    invalidNameHint: (id) =>
      `The folder name "${id}" breaks the Studio naming rule (lower-case letters, digits and hyphens, at most 60 characters). Your AI assistant cannot reach this production by name; rename the folder to a name that follows the rule.`,
    checksDone: (done, total) => `${done} of ${total} checks done`,
    stageNow: (stage, state) => `${stage}: ${state}`,
    moreFiles: 'Other files',
    moreFilesHint: 'Files in sub-folders and files the editor cannot open. Your AI assistant can add files here too.',
    images: 'Images',
    imagesHint: 'Images in this production’s assets folder.',
    noImages: 'No images yet.',
    imageMissing: (file) => `${file} cannot be shown`,
    copyLocator: (label) => `the path of ${label}`,
  },
});
