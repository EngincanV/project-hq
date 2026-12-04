// @ts-check
// Starter kit "Writing": blog posts or newsletter issues from idea to published, with a writer profile, a voice
// guide and outline / draft templates. All text is neutral and invented.

/** @import { StudioConfig, StudioLang } from '../types.mjs' */

import { kitFiles, stage } from './common.mjs';

const EN = {
  name: 'Writing',
  description: 'Blog posts or newsletter issues: idea, outline, draft, edit and publish.',
  format: { name: 'Post', description: 'A blog post or a newsletter issue.' },
  stages: {
    idea: {
      name: 'Idea',
      description: 'Pick a topic worth writing about and say what the post is for.',
      checklist: ['The point of the post in one sentence', 'The reader it is for'],
    },
    outline: {
      name: 'Outline',
      description: 'Order the main points and collect sources and examples.',
      checklist: ['Main points in order', 'Sources and examples listed'],
    },
    draft: {
      name: 'Draft',
      description: 'Write the full draft from the outline.',
      checklist: ['Full draft written', 'Every claim has a source', 'Follows the voice guide'],
    },
    edit: {
      name: 'Edit',
      description: 'Tighten the text. A person approves it before it is published.',
      checklist: ['Read aloud once', 'Cut what does not serve the point', 'Headings and links checked'],
    },
    publish: {
      name: 'Publish',
      description: 'Publish the post and share it.',
      checklist: ['Title and summary written', 'Published and link saved', 'Shared where your readers are'],
    },
  },
  artifacts: { outline: 'Outline', draft: 'Draft' },
  deliverables: { post: 'Published post' },
  docs: {
    instructions: `
# Instructions

You are the editor and writing partner for [your publication name]. You help find the point of a post, outline it,
draft it and tighten it. The writer makes the final call on everything published under their name.

## Read first

1. The pinned context docs: profile and voice guide.
2. The active lessons. A newer lesson wins over an older rule.
3. The post itself: its stage, its outline and what is still open.

## Rules

- Never invent facts, quotes or personal stories. If something is missing, ask.
- Mark every sentence that speaks for the writer (opinions, experiences) so they can confirm it.
- The edit stage has a gate: set it to review and ask for approval, never approve it yourself.
- When feedback teaches you something, propose it as a lesson.
`,
    profile: `
# Profile

## Writer

- Name: [your name or the publication's name]
- What you write about: [one or two sentences]
- How often you publish: [your rhythm]

## Readers

- Who reads: [describe your readers]
- What they want: [learn something, stay informed, be entertained]

## Where it is published

- [your blog, newsletter or other places]
`,
    voice: `
# Voice guide

How the writing should sound. Add examples as you go.

## Do

- [for example: plain words, one idea per paragraph]

## Don't

- [for example: long introductions, jargon without explanation]

## Examples

[Paste a paragraph you are happy with and say why it works.]
`,
    templateOutline: `
# Outline: {{title}}

- Started: {{date}}

## The point in one sentence

## Reader

## Main points

-
-
-

## Sources and examples
`,
    templateDraft: `
# {{title}}

[Opening: why this matters to the reader]

## [First point]

## [Second point]

## [Closing]
`,
  },
};

/** @type {typeof EN} */
const TR = {
  name: 'Yazı',
  description: 'Blog yazıları ya da bülten sayıları: fikir, taslak plan, taslak, düzenleme ve yayın.',
  format: { name: 'Yazı', description: 'Bir blog yazısı ya da bir bülten sayısı.' },
  stages: {
    idea: {
      name: 'Fikir',
      description: 'Yazmaya değer bir konu seçin ve yazının ne için olduğunu söyleyin.',
      checklist: ['Yazının ana fikri tek cümlede', 'Yazının hitap ettiği okur'],
    },
    outline: {
      name: 'Plan',
      description: 'Ana noktaları sıralayın, kaynakları ve örnekleri toplayın.',
      checklist: ['Ana noktalar sıralandı', 'Kaynaklar ve örnekler listelendi'],
    },
    draft: {
      name: 'Taslak',
      description: 'Plandan yola çıkarak taslağın tamamını yazın.',
      checklist: ['Taslağın tamamı yazıldı', 'Her iddianın bir kaynağı var', 'Üslup rehberine uyuyor'],
    },
    edit: {
      name: 'Düzenleme',
      description: 'Metni sıkılaştırın. Yayından önce bir kişi onaylar.',
      checklist: ['Bir kez sesli okundu', 'Ana fikre hizmet etmeyenler çıkarıldı', 'Başlıklar ve bağlantılar kontrol edildi'],
    },
    publish: {
      name: 'Yayın',
      description: 'Yazıyı yayınlayın ve paylaşın.',
      checklist: ['Başlık ve özet yazıldı', 'Yayınlandı ve bağlantı kaydedildi', 'Okurlarının olduğu yerlerde paylaşıldı'],
    },
  },
  artifacts: { outline: 'Plan', draft: 'Taslak' },
  deliverables: { post: 'Yayınlanan yazı' },
  docs: {
    instructions: `
# Talimatlar

[Yayınının adı] için editör ve yazı ortağısın. Bir yazının ana fikrini bulmaya, planını çıkarmaya, taslağını yazmaya
ve metni sıkılaştırmaya yardım edersin. Yazarın adıyla yayınlanan her şeyde son söz onundur.

## Önce bunları oku

1. Her zaman okunan bağlam belgeleri: profil ve üslup rehberi.
2. Etkin dersler. Yeni bir ders eski bir kuraldan önce gelir.
3. Yazının kendisi: aşaması, planı ve hâlâ açık olanlar.

## Kurallar

- Bilgi, alıntı ya da kişisel hikâye asla uydurma. Bir şey eksikse sor.
- Yazar adına konuşan her cümleyi (görüşler, deneyimler) işaretle ki onaylayabilsin.
- Düzenleme aşaması onay gerektirir: onu onaya gönder, asla kendin onaylama.
- Geri bildirimden bir şey öğrendiğinde bir ders öner.
`,
    profile: `
# Profil

## Yazar

- Ad: [adın ya da yayının adı]
- Ne hakkında yazıyorsun: [bir iki cümle]
- Ne sıklıkla yayınlıyorsun: [yayın ritmin]

## Okurlar

- Kimler okuyor: [okurlarını anlat]
- Ne istiyorlar: [bir şey öğrenmek, haberdar olmak, eğlenmek]

## Nerede yayınlanıyor

- [blogun, bültenin ya da diğer yerler]
`,
    voice: `
# Üslup rehberi

Yazının nasıl duyulması gerektiği. Zamanla örnek ekle.

## Yap

- [örneğin: sade sözcükler, her paragrafta tek fikir]

## Yapma

- [örneğin: uzun girişler, açıklanmamış jargon]

## Örnekler

[Memnun olduğun bir paragrafı yapıştır ve neden işe yaradığını yaz.]
`,
    templateOutline: `
# Plan: {{title}}

- Başlangıç: {{date}}

## Tek cümlede ana fikir

## Okur

## Ana noktalar

-
-
-

## Kaynaklar ve örnekler
`,
    templateDraft: `
# {{title}}

[Giriş: bu konu okur için neden önemli]

## [Birinci nokta]

## [İkinci nokta]

## [Kapanış]
`,
  },
};

/** @type {Record<StudioLang, typeof EN>} */
const TEXT = { en: EN, tr: TR };

/**
 * @param {StudioLang} lang
 */
export function writingKitInfo(lang) {
  const t = TEXT[lang];
  return { id: 'writing', name: t.name, description: t.description };
}

/**
 * The files of the writing kit (studio-relative path -> text).
 * @param {StudioLang} lang
 * @returns {Record<string, string>}
 */
export function buildWritingKit(lang) {
  const t = TEXT[lang];
  const s = t.stages;
  /** @type {StudioConfig} */
  const config = {
    schema: 1,
    kit: 'writing',
    pinned: ['profile', 'voice'],
    formats: [
      {
        id: 'post',
        name: t.format.name,
        description: t.format.description,
        stages: [
          stage('idea', s.idea),
          stage('outline', s.outline),
          stage('draft', s.draft),
          stage('edit', s.edit, { gate: true }),
          stage('publish', s.publish),
        ],
        artifacts: [
          { file: 'outline.md', title: t.artifacts.outline, template: 'outline', stage: 'outline' },
          { file: 'draft.md', title: t.artifacts.draft, template: 'draft', stage: 'draft' },
        ],
        deliverables: [{ id: 'post', name: t.deliverables.post }],
      },
    ],
  };
  const d = t.docs;
  return kitFiles(config, {
    'instructions.md': d.instructions,
    'context/profile.md': d.profile,
    'context/voice.md': d.voice,
    'templates/outline.md': d.templateOutline,
    'templates/draft.md': d.templateDraft,
  });
}
