// Strings of the Studio setup page: the formats editor, the storage meter and the studio.json text editor.
import { defineMessages } from '../../i18n';
import type { ConfigProblem } from './model';

interface SetupMessages {
  title: string;
  intro: string;
  formats: string;
  formatsHint: string;
  addFormat: string;
  newFormatName: string;
  newFormatPlaceholder: string;
  formatName: string;
  description: string;
  idLabel: (id: string) => string;
  idHint: string;
  moveUp: (name: string) => string;
  moveDown: (name: string) => string;
  remove: (name: string) => string;
  // stages
  stages: string;
  addStage: string;
  newStageName: string;
  newStagePlaceholder: (format: string) => string;
  stageName: string;
  needsApproval: string;
  needsApprovalHint: string;
  playbook: string;
  none: string;
  missingDoc: (name: string) => string;
  checklist: string;
  checklistHint: string;
  checklistCount: (n: number) => string;
  showStage: (name: string) => string;
  hideStage: (name: string) => string;
  // artefacts
  artifacts: string;
  artifactsHint: string;
  addArtifact: string;
  newArtifactFile: string;
  artifactFile: string;
  artifactTitle: string;
  template: string;
  stage: string;
  noArtifacts: string;
  // deliverables
  deliverables: string;
  deliverablesHint: string;
  addDeliverable: string;
  newDeliverableName: string;
  deliverableName: string;
  deliverableSpec: string;
  deliverableSpecPlaceholder: string;
  noDeliverables: string;
  // saving
  unsaved: string;
  unsavedWithProblems: (n: number) => string;
  save: string;
  discard: string;
  saved: string;
  leaveTitle: string;
  leaveText: string;
  leaveConfirm: string;
  stay: string;
  problems: Record<ConfigProblem['code'], string>;
  otherProblems: string;
  // removal
  removeFormatTitle: (name: string) => string;
  removeFormatText: (n: number) => string;
  removeStageTitle: (name: string) => string;
  removeStageText: (n: number) => string;
  removeConfirm: string;
  cancel: string;
  // storage
  storage: string;
  storageRule: string;
  storageUsage: (used: string, budget: string, percent: number) => string;
  storageFiles: (n: number) => string;
  storageWarn: string;
  storageOver: string;
  storageMeasure: string;
  storageMeasuring: string;
  storageLabel: string;
  // raw editor
  rawTitle: string;
  rawHint: string;
  rawOpen: string;
  rawClose: string;
  invalidTitle: string;
  invalidText: string;
  formatsChangedElsewhere: string;
  rawLabel: string;
  rawSave: string;
  rawDiscard: string;
  rawSaved: string;
  rawUnsaved: string;
  rawJsonError: (detail: string) => string;
  rawNotObject: string;
  rawProblems: string;
  rawChanged: string;
  rawLoadLatest: string;
  rawLeaveText: string;
  // assistant guidance lock
  guidanceTitle: string;
  guidanceSwitch: string;
  guidanceText: string;
  guidanceImportHint: string;
  guidanceOpened: string;
  guidanceLocked: string;
}

export const setupMessages = defineMessages<SetupMessages>({
  tr: {
    title: 'Kurulum',
    intro:
      'Formatlar ürettiğin içerik türleridir. Her formatın aşamaları, başlangıç dosyaları ve teslimleri vardır; yeni bir üretim seçtiği formatın hattından geçer.',
    formats: 'Formatlar',
    formatsHint: 'Kimlikler addan bir kez türetilir ve sonra değişmez, çünkü üretimler onlara bağlıdır.',
    addFormat: 'Format ekle',
    newFormatName: 'Yeni formatın adı',
    newFormatPlaceholder: 'Örn. Bülten sayısı',
    formatName: 'Format adı',
    description: 'Açıklama',
    idLabel: (id) => `kimlik: ${id}`,
    idHint: 'Değişmez',
    moveUp: (name) => `${name} yukarı taşı`,
    moveDown: (name) => `${name} aşağı taşı`,
    remove: (name) => `${name} kaldır`,
    stages: 'Aşamalar',
    addStage: 'Aşama ekle',
    newStageName: 'Yeni aşamanın adı',
    newStagePlaceholder: (format) => `${format} için yeni aşama`,
    stageName: 'Aşama adı',
    needsApproval: 'Onay gerekir',
    needsApprovalHint: 'Bu aşama sen onaylamadan bitmez ve sonraki aşamalar başlayamaz.',
    playbook: 'Yöntem',
    none: 'Yok',
    missingDoc: (name) => `${name} (dosya yok)`,
    checklist: 'Kontrol listesi',
    checklistHint: 'Her satır bir madde. Üretimler işaretleri maddenin metniyle tutar: bir maddenin metnini değiştirirsen yalnızca o madde işaretsiz kalır.',
    checklistCount: (n) => `${n} kontrol`,
    showStage: (name) => `${name} ayarlarını göster`,
    hideStage: (name) => `${name} ayarlarını gizle`,
    artifacts: 'Başlangıç dosyaları',
    artifactsHint: 'Yeni bir üretim bu metin dosyalarıyla başlar; şablon seçersen içerik şablondan gelir.',
    addArtifact: 'Dosya ekle',
    newArtifactFile: 'Yeni dosyanın adı',
    artifactFile: 'Dosya adı',
    artifactTitle: 'Başlık',
    template: 'Şablon',
    stage: 'Aşama',
    noArtifacts: 'Başlangıç dosyası yok.',
    deliverables: 'Teslimler',
    deliverablesHint: 'Bir üretimin sonunda ortaya çıkanlar: yayımlanan dosya, kapak görseli, duyuru metni...',
    addDeliverable: 'Teslim ekle',
    newDeliverableName: 'Yeni teslimin adı',
    deliverableName: 'Teslim adı',
    deliverableSpec: 'Özellik',
    deliverableSpecPlaceholder: 'Örn. 16:9',
    noDeliverables: 'Teslim yok.',
    unsaved: 'Kaydedilmemiş değişiklikler var.',
    unsavedWithProblems: (n) => `Kaydetmeden önce ${n} sorunu düzelt.`,
    save: 'Değişiklikleri kaydet',
    discard: 'Vazgeç',
    saved: 'Kurulum kaydedildi',
    leaveTitle: 'Kaydetmeden çıkılsın mı?',
    leaveText: 'Formatlarda kaydedilmemiş değişiklikler var. Çıkarsan bu değişiklikler silinir.',
    leaveConfirm: 'Değişiklikleri sil ve çık',
    stay: 'Sayfada kal',
    problems: {
      no_formats: 'En az bir format ekle.',
      no_stages: 'Bu formata en az bir aşama ekle.',
      invalid_id: 'Kimlik geçersiz: küçük harf, rakam ve tire kullanılmalı. studio.json’ı metin olarak düzelt.',
      duplicate_id: 'Bu kimlik ya da dosya adı iki kez kullanılmış.',
      empty_name: 'Bir ad gir.',
      invalid_artifact_file: 'script.md gibi düz bir metin dosyası adı gir.',
      unknown_artifact_stage: 'Bu formatın aşamalarından birini seç.',
      invalid_doc_name: 'Belge adı geçersiz: küçük harf, rakam ve tire kullanılmalı.',
    },
    otherProblems: 'Diğer sorunlar',
    removeFormatTitle: (name) => `${name} kaldırılsın mı?`,
    removeFormatText: (n) =>
      `${n} üretim bu formatı kullanıyor. Kaldırırsan panoda “Diğer” sütununda görünürler; dosyalarına dokunulmaz.`,
    removeStageTitle: (name) => `${name} aşaması kaldırılsın mı?`,
    removeStageText: (n) =>
      `${n} üretim bu aşamayı kullanıyor. Şu an bu aşamada olanlar panoda “Diğer” sütununa geçer; dosyalarına dokunulmaz.`,
    removeConfirm: 'Kaldır',
    cancel: 'Vazgeç',
    storage: 'Depolama',
    storageRule:
      'Studio’da yalnızca metin dosyaları (en fazla 1 MB) ve küçük görseller (en fazla 5 MB) tutulur. Videolar, ses kayıtları ve diğer büyük dosyalar depoya girmez; üretime bağlantı olarak eklenir.',
    storageUsage: (used, budget, percent) => `${used} / ${budget} (%${percent})`,
    storageFiles: (n) => `${n} dosya`,
    storageWarn: 'Studio klasörü bütçesine yaklaşıyor. Büyük görselleri küçült ya da dışarıda tut.',
    storageOver: 'Studio klasörü bütçesini aştı. Yapay zekâ yardımcın yeni görsel ekleyemez; büyük dosyaları dışarı taşı.',
    storageMeasure: 'Yeniden hesapla',
    storageMeasuring: 'Hesaplanıyor…',
    storageLabel: 'Studio klasörünün doluluğu',
    rawTitle: 'studio.json’ı metin olarak düzenle',
    rawHint: 'Metni değiştir, sonra Kaydet’e bas. Yalnızca geçerli bir studio.json kaydedilir; yarım kalan bir düzenleme dosyaya yazılmaz.',
    rawOpen: 'Metin düzenleyiciyi aç',
    rawClose: 'Metin düzenleyiciyi kapat',
    invalidTitle: 'studio.json okunamadı',
    invalidText: 'Dosya geçerli bir JSON nesnesi değil. Aşağıda düzelt ve kaydet; geçerli olunca Studio yeniden açılır.',
    formatsChangedElsewhere:
      'Formatlar sen düzenlerken başka bir yerden (örneğin yapay zekâ yardımcısı) değişti, bu yüzden kaydedilmedi. Taslağını bırakıp son hâlinden yeniden düzenle.',
    rawLabel: 'studio.json metni',
    rawSave: 'Kaydet',
    rawDiscard: 'Değişiklikleri bırak',
    rawSaved: 'studio.json kaydedildi',
    rawUnsaved: 'Kaydedilmemiş değişiklikler var.',
    rawJsonError: (detail) => `JSON geçerli değil: ${detail}`,
    rawNotObject: 'Dosya bir JSON nesnesi olmalı ({ ile başlamalı).',
    rawProblems: 'Kaydetmeden önce şu sorunları düzelt:',
    rawChanged: 'studio.json sen düzenlerken başka bir yerden değişti. Kaydedersen o değişiklikler kaybolur; önce son hâlini yükle.',
    rawLoadLatest: 'Son hâlini yükle (düzenlemelerim silinir)',
    rawLeaveText: 'studio.json metninde kaydedilmemiş değişiklikler var. Şimdi çıkarsan kaybolurlar.',
    guidanceTitle: 'Yapay zekâ yardımcısı',
    guidanceSwitch: 'Yapay zekâ yardımcısı talimatları ve her zaman okunan bağlamı düzenleyebilsin',
    guidanceText:
      'Varsayılan olarak kapalı: yardımcının okuduğu bir sayfa ya da dosya ona talimatlarını değiştirmesini söylerse, bu değişiklik sonraki her oturumu etkilerdi.',
    guidanceImportHint: 'Mevcut belgelerini yardımcıyla içe aktarmak için geçici olarak aç, iş bitince yeniden kapat.',
    guidanceOpened: 'Yardımcı artık talimatları ve her zaman okunan bağlamı düzenleyebilir. İşin bitince yeniden kapat.',
    guidanceLocked: 'Talimatlar ve her zaman okunan bağlam yardımcıya kapatıldı.',
  },
  en: {
    title: 'Setup',
    intro:
      'Formats are the kinds of content you make. Each format has stages, starter files and deliverables; a new production moves through the pipeline of its format.',
    formats: 'Formats',
    formatsHint: 'Ids are derived from the name once and never change afterwards, because productions refer to them.',
    addFormat: 'Add format',
    newFormatName: 'Name of the new format',
    newFormatPlaceholder: 'e.g. Newsletter issue',
    formatName: 'Format name',
    description: 'Description',
    idLabel: (id) => `id: ${id}`,
    idHint: 'Never changes',
    moveUp: (name) => `Move ${name} up`,
    moveDown: (name) => `Move ${name} down`,
    remove: (name) => `Remove ${name}`,
    stages: 'Stages',
    addStage: 'Add stage',
    newStageName: 'Name of the new stage',
    newStagePlaceholder: (format) => `New stage for ${format}`,
    stageName: 'Stage name',
    needsApproval: 'Needs approval',
    needsApprovalHint: 'The stage ends only with your approval, and later stages cannot start before it.',
    playbook: 'Playbook',
    none: 'None',
    missingDoc: (name) => `${name} (file missing)`,
    checklist: 'Checklist',
    checklistHint: 'One item per line. Productions keep their ticks by item text: changing an item’s text unticks only that item.',
    checklistCount: (n) => (n === 1 ? '1 check' : `${n} checks`),
    showStage: (name) => `Show settings of ${name}`,
    hideStage: (name) => `Hide settings of ${name}`,
    artifacts: 'Starter files',
    artifactsHint: 'A new production starts with these text files; with a template, the content comes from it.',
    addArtifact: 'Add file',
    newArtifactFile: 'Name of the new file',
    artifactFile: 'File name',
    artifactTitle: 'Title',
    template: 'Template',
    stage: 'Stage',
    noArtifacts: 'No starter files.',
    deliverables: 'Deliverables',
    deliverablesHint: 'What a production ends with: the published file, a cover image, an announcement...',
    addDeliverable: 'Add deliverable',
    newDeliverableName: 'Name of the new deliverable',
    deliverableName: 'Deliverable name',
    deliverableSpec: 'Spec',
    deliverableSpecPlaceholder: 'e.g. 16:9',
    noDeliverables: 'No deliverables.',
    unsaved: 'You have unsaved changes.',
    unsavedWithProblems: (n) => (n === 1 ? 'Fix 1 problem before saving.' : `Fix ${n} problems before saving.`),
    save: 'Save changes',
    discard: 'Discard',
    saved: 'Setup saved',
    leaveTitle: 'Leave without saving?',
    leaveText: 'The formats have unsaved changes. If you leave now, they are lost.',
    leaveConfirm: 'Discard and leave',
    stay: 'Stay on this page',
    problems: {
      no_formats: 'Add at least one format.',
      no_stages: 'Add at least one stage to this format.',
      invalid_id: 'The id is not valid: it must use lower-case letters, digits and dashes. Fix studio.json as text.',
      duplicate_id: 'This id or file name is used twice.',
      empty_name: 'Enter a name.',
      invalid_artifact_file: 'Enter a plain text file name such as script.md.',
      unknown_artifact_stage: 'Pick one of this format’s stages.',
      invalid_doc_name: 'The doc name is not valid: it must use lower-case letters, digits and dashes.',
    },
    otherProblems: 'Other problems',
    removeFormatTitle: (name) => `Remove ${name}?`,
    removeFormatText: (n) =>
      n === 1
        ? '1 production uses this format. After removing it, the production shows up under “Other” on the board; its files are not touched.'
        : `${n} productions use this format. After removing it, they show up under “Other” on the board; their files are not touched.`,
    removeStageTitle: (name) => `Remove the stage ${name}?`,
    removeStageText: (n) =>
      n === 1
        ? '1 production uses this stage. If it is currently in this stage, it moves to “Other” on the board; its files are not touched.'
        : `${n} productions use this stage. Those currently in this stage move to “Other” on the board; their files are not touched.`,
    removeConfirm: 'Remove',
    cancel: 'Cancel',
    storage: 'Storage',
    storageRule:
      'Studio keeps only text files (up to 1 MB) and small images (up to 5 MB). Videos, audio and other large files never go into the repo; link them to a production instead.',
    storageUsage: (used, budget, percent) => `${used} of ${budget} (${percent}%)`,
    storageFiles: (n) => (n === 1 ? '1 file' : `${n} files`),
    storageWarn: 'The studio folder is getting close to its budget. Shrink large images or keep them elsewhere.',
    storageOver: 'The studio folder is over its budget. Your AI collaborator cannot add images; move large files out.',
    storageMeasure: 'Measure again',
    storageMeasuring: 'Measuring…',
    storageLabel: 'Studio folder usage',
    rawTitle: 'Edit studio.json as text',
    rawHint: 'Change the text, then press Save. Only a valid studio.json is saved; a half-finished edit never reaches the file.',
    rawOpen: 'Open text editor',
    rawClose: 'Close text editor',
    invalidTitle: 'studio.json could not be read',
    invalidText: 'The file is not a valid JSON object. Fix it below and save; Studio opens again once it is valid.',
    formatsChangedElsewhere:
      'The formats changed elsewhere (for example by your AI assistant) while you were editing, so nothing was saved. Discard your draft and edit the latest version.',
    rawLabel: 'studio.json text',
    rawSave: 'Save',
    rawDiscard: 'Discard changes',
    rawSaved: 'studio.json saved',
    rawUnsaved: 'You have unsaved changes.',
    rawJsonError: (detail) => `The JSON is not valid: ${detail}`,
    rawNotObject: 'The file must be a JSON object (start with {).',
    rawProblems: 'Fix these problems before saving:',
    rawChanged: 'studio.json changed elsewhere while you were editing. Saving now would lose those changes; load the latest version first.',
    rawLoadLatest: 'Load the latest version (drops my edits)',
    rawLeaveText: 'The studio.json text has unsaved changes. If you leave now, they are lost.',
    guidanceTitle: 'AI assistant',
    guidanceSwitch: 'Let the assistant edit instructions and pinned context',
    guidanceText:
      'Off by default: if a page or file your assistant reads told it to change its instructions, that change would steer every later session.',
    guidanceImportHint: 'Switch it on for a moment to import your existing docs with the assistant, then switch it off again.',
    guidanceOpened: 'The assistant can now edit the instructions and pinned context. Switch it off again when you are done.',
    guidanceLocked: 'The instructions and pinned context are locked for the assistant again.',
  },
});
