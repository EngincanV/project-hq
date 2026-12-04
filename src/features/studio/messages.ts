// Studio strings shared by the shell, the first-run setup and the hooks: section names, stage states, statuses
// and the refusals of the shared model. The productions board and detail page use productionMessages.ts, the
// setup page setupMessages.ts.
import { defineMessages } from '../../i18n';
import type { ProductionStatus, RefusalCode, StageState } from './model';
import type { StudioSection } from './routes';

export interface StudioMessages {
  sectionsLabel: string;
  sections: Record<StudioSection, string>;
  // first run
  setupTitle: string;
  setupText: string[];
  kitsLabel: string;
  setupButton: string;
  setupDone: (written: number, skipped: number) => string;
  setupFailed: (error: string) => string;
  // broken config
  invalidTitle: string;
  invalidText: string;
  invalidAction: string;
  loadError: string;
  // hooks
  configUnavailable: string;
  configInvalidNotSaved: string;
  productionUnavailable: string;
  saveFailed: (error: string) => string;
  changedElsewhere: (file: string) => string;
  alreadyExists: (file: string) => string;
  unreadableFile: (file: string) => string;
  budgetOver: (file: string, used: string, budget: string) => string;
  budgetWarn: (percent: number, budget: string) => string;
  refusals: Record<RefusalCode, string>;
  // shared labels
  stageStates: Record<StageState, string>;
  statuses: Record<ProductionStatus, string>;
}

export const studioMessages = defineMessages<StudioMessages>({
  tr: {
    sectionsLabel: 'Studio bölümleri',
    sections: {
      productions: 'Üretimler',
      instructions: 'Talimatlar',
      context: 'Bağlam',
      playbooks: 'Yöntemler',
      templates: 'Şablonlar',
      lessons: 'Dersler',
      characters: 'Karakterler',
      visuals: 'Görsel setler',
      setup: 'Kurulum',
    },
    setupTitle: 'Studio’yu kur',
    setupText: [
      'Studio, içerik üretimini adım adım yürüttüğün yerdir: formatlarını, aşamalarını ve onay noktalarını sen belirlersin, her üretim bu hattan geçer.',
      'Talimatlar, bağlam belgeleri, yöntemler ve dersler yapay zekâ yardımcının okuması için burada durur. Hepsi deponda düz Markdown ve JSON dosyalarıdır.',
    ],
    kitsLabel: 'Başlangıç paketi',
    setupButton: 'Studio’yu kur',
    setupDone: (written, skipped) =>
      skipped > 0 ? `Studio kuruldu: ${written} dosya eklendi, var olan ${skipped} dosyaya dokunulmadı.` : `Studio kuruldu: ${written} dosya eklendi.`,
    setupFailed: (error) => `Studio kurulamadı: ${error}`,
    invalidTitle: 'studio.json okunamadı',
    invalidText:
      'Dosya geçerli bir JSON nesnesi değil. Studio onu senin yerine düzeltmez ya da üzerine yazmaz; metin olarak açıp düzeltebilirsin.',
    invalidAction: 'studio.json’ı metin olarak düzenle',
    loadError: 'Studio yüklenemedi',
    configUnavailable: 'studio.json okunamadığı için değişiklik kaydedilmedi.',
    configInvalidNotSaved: 'Ayarlarda hata olduğu için kaydedilmedi. İşaretli alanları düzelt.',
    productionUnavailable: 'production.json okunamadı.',
    saveFailed: (error) => `Kaydedilemedi: ${error}`,
    changedElsewhere: (file) =>
      `${file} kaydedilemedi, çünkü sen kaydederken başka bir yerden (yapay zekâ yardımcısı, başka bir sekme ya da düzenleyici) defalarca değişti. Sayfadaki son hâline bakıp tekrar dene.`,
    alreadyExists: (file) => `${file} zaten var, üzerine yazılmadı. Başka bir ad seç.`,
    unreadableFile: (file) => `${file} geçerli bir JSON dosyası değil, bu yüzden değiştirilmedi. Önce dosyayı düzelt.`,
    budgetOver: (file, used, budget) =>
      `${file} eklenmedi: Studio ${budget} sınırını aşardı (şu an ${used} dolu). Büyük medyayı depoya koymak yerine bağlantı olarak ekle (üretimde ya da karakter setinde dış dosya olarak) veya artık gerekmeyen görselleri sil.`,
    budgetWarn: (percent, budget) =>
      `Studio, ${budget} sınırının %${percent} kadarını kullanıyor. Büyük medyayı depoya koymak yerine bağlantı olarak ekle.`,
    refusals: {
      unknown_format: 'Bu üretimin formatı artık yok. Formatı Kurulum’da geri ekle ya da üretimi taşı.',
      unknown_stage: 'Bu aşama formatta artık yok.',
      invalid_state: 'Bu aşama durumu geçerli değil.',
      gate_pending: 'Önceki onaylı aşama henüz onaylanmadı; önce onu onayla.',
      agent_cannot_approve: 'Bu aşamayı yalnızca bir kişi onaylayabilir.',
      agent_cannot_skip_gate: 'Onay gerektiren bir aşamayı yalnızca bir kişi atlayabilir.',
      agent_cannot_reopen_approved: 'Bir kişinin onayladığı ya da atladığı aşamayı yalnızca bir kişi yeniden açabilir.',
      gate_needs_approval: 'Bu aşama onay gerektiriyor; bitirmek yerine onaya gönder.',
      not_gated: 'Bu aşama onay gerektirmiyor; onaylamak yerine bitir.',
      invalid_check: 'Bu kontrol maddesi artık yok.',
      unknown_deliverable: 'Bu teslim artık formatta yok.',
      invalid_asset: 'Bağlantı eksik ya da geçersiz. Bir adres ya da yol gir (data: adresleri olmaz).',
      invalid_field: 'Bu değer geçerli değil.',
      invalid_id: 'Bu kimlik geçerli değil.',
      invalid_lesson: 'Ders geçerli değil.',
      unknown_lesson: 'Bu ders bulunamadı.',
      invalid_log: 'Not boş olamaz.',
    },
    stageStates: {
      todo: 'Başlanmadı',
      doing: 'Sürüyor',
      review: 'Onay bekliyor',
      approved: 'Onaylandı',
      done: 'Bitti',
      skipped: 'Atlandı',
    },
    statuses: {
      active: 'Sürüyor',
      paused: 'Beklemede',
      done: 'Bitti',
      archived: 'Arşivlendi',
    },
  },
  en: {
    sectionsLabel: 'Studio sections',
    sections: {
      productions: 'Productions',
      instructions: 'Instructions',
      context: 'Context',
      playbooks: 'Playbooks',
      templates: 'Templates',
      lessons: 'Lessons',
      characters: 'Characters',
      visuals: 'Visuals',
      setup: 'Setup',
    },
    setupTitle: 'Set up Studio',
    setupText: [
      'Studio is where you produce content step by step: you define your formats, their stages and the points that need your approval, and every production moves through that pipeline.',
      'Instructions, context docs, playbooks and lessons live here for your AI collaborator to read. It is all plain Markdown and JSON in your repo.',
    ],
    kitsLabel: 'Starter kit',
    setupButton: 'Set up Studio',
    setupDone: (written, skipped) =>
      skipped > 0
        ? `Studio is set up: ${written} files added, ${skipped} existing files left as they were.`
        : `Studio is set up: ${written} files added.`,
    setupFailed: (error) => `Could not set up Studio: ${error}`,
    invalidTitle: 'studio.json could not be read',
    invalidText:
      'The file is not a valid JSON object. Studio will not fix or overwrite it for you; open it as text and correct it.',
    invalidAction: 'Edit studio.json as text',
    loadError: 'Could not load Studio',
    configUnavailable: 'studio.json could not be read, so the change was not saved.',
    configInvalidNotSaved: 'Not saved because the setup has errors. Fix the marked fields.',
    productionUnavailable: 'production.json could not be read.',
    saveFailed: (error) => `Could not save: ${error}`,
    changedElsewhere: (file) =>
      `${file} was not saved because it kept changing elsewhere (your AI assistant, another tab or an editor) while you saved. Check its latest state on the page and try again.`,
    alreadyExists: (file) => `${file} already exists and was not overwritten. Choose another name.`,
    unreadableFile: (file) => `${file} is not a valid JSON file, so it was not changed. Fix the file first.`,
    budgetOver: (file, used, budget) =>
      `${file} was not added: the studio would go over its ${budget} budget (${used} used now). Link large media instead of storing it in the repo (as an external file of the production or character set), or delete images you no longer need.`,
    budgetWarn: (percent, budget) =>
      `The studio now uses ${percent}% of its ${budget} budget. Link large media instead of storing it in the repo.`,
    refusals: {
      unknown_format: 'This production’s format no longer exists. Add it back in Setup or move the production.',
      unknown_stage: 'This stage is no longer part of the format.',
      invalid_state: 'That stage state is not valid.',
      gate_pending: 'An earlier stage still needs approval; approve it first.',
      agent_cannot_approve: 'Only a person can approve this stage.',
      agent_cannot_skip_gate: 'Only a person can skip a stage that needs approval.',
      agent_cannot_reopen_approved: 'Only a person can reopen a stage that a person approved or skipped.',
      gate_needs_approval: 'This stage needs approval; request approval instead of finishing it.',
      not_gated: 'This stage does not need approval; finish it instead.',
      invalid_check: 'That checklist item no longer exists.',
      unknown_deliverable: 'That deliverable is no longer part of the format.',
      invalid_asset: 'The link is missing or not valid. Enter a URL or a path (data: URLs are not allowed).',
      invalid_field: 'That value is not valid.',
      invalid_id: 'That id is not valid.',
      invalid_lesson: 'The lesson is not valid.',
      unknown_lesson: 'That lesson was not found.',
      invalid_log: 'The note cannot be empty.',
    },
    stageStates: {
      todo: 'Not started',
      doing: 'In progress',
      review: 'Awaiting approval',
      approved: 'Approved',
      done: 'Done',
      skipped: 'Skipped',
    },
    statuses: {
      active: 'Active',
      paused: 'Paused',
      done: 'Done',
      archived: 'Archived',
    },
  },
});
