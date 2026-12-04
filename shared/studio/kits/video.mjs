// @ts-check
// Starter kit "Video channel": a long and a short video format, starter instructions, context docs (profile, style
// guide, process), playbook stubs and artefact templates. All text is neutral and invented; the user replaces the
// bracketed hints and the playbooks with their own procedure and tools.

/** @import { StudioConfig, StudioLang } from '../types.mjs' */

import { kitFiles, stage } from './common.mjs';

const EN = {
  name: 'Video channel',
  description: 'Long and short videos: brief, research, script, visuals, voice, edit, review and publish.',
  long: { name: 'Long video', description: 'A full-length video for the main channel.' },
  short: { name: 'Short video', description: 'A short vertical video, on its own or cut from a long one.' },
  stages: {
    brief: {
      name: 'Brief',
      description: 'Agree on the topic, the audience, the angle and the length before any research.',
      checklist: ['Topic and angle written down', 'Target audience named', 'Target length agreed', 'Links and source material collected'],
    },
    research: {
      name: 'Research',
      description: 'Collect facts from primary sources and note where each one comes from.',
      checklist: ['Every fact has a source', 'Numbers checked against a second source', 'Open questions listed for the creator'],
    },
    script: {
      name: 'Script',
      description: "Write the script in the creator's voice. A person approves it before production starts.",
      checklist: [
        'Follows the style guide',
        'The opening hooks the viewer right away',
        'Every personal statement confirmed by the creator',
        'Length matches the target',
      ],
    },
    visualPlan: {
      name: 'Visual plan',
      description: 'Plan what is on screen for each part of the script.',
      checklist: ['A visual idea for each section', 'Visual set chosen or created', 'Material to capture or create listed'],
    },
    voice: {
      name: 'Voice',
      description: 'Record or produce the narration from the approved script.',
      checklist: ['Narration matches the approved script', 'Levels even, no noise or clipped words', 'Audio files attached as asset links'],
    },
    edit: {
      name: 'Edit',
      description: 'Put narration, visuals and music together into the video.',
      checklist: ['Visuals follow the plan', 'On-screen text checked for typos', 'Export attached as an asset link'],
    },
    review: {
      name: 'Review',
      description: 'The creator watches the full cut and approves it or lists changes.',
      checklist: ['Feedback written down with timestamps', 'Every change made or answered'],
    },
    publish: {
      name: 'Publish',
      description: 'Prepare the title, description and thumbnail, then publish.',
      checklist: ['Metadata written in metadata.md', 'Thumbnail ready', 'Publish date set', 'Video link saved in the deliverables'],
    },
    afterPublish: {
      name: 'After publish',
      description: 'Follow up once the video is out and capture what you learned.',
      checklist: ['Short published and linked', 'Comments answered', 'Lessons proposed from feedback and results'],
    },
    shortBrief: {
      name: 'Brief',
      description: 'Pick the single idea or the part of a long video the short is about.',
      checklist: ['One idea, stated in a sentence', 'Hook written'],
    },
    shortScript: {
      name: 'Script',
      description: 'Write the short script. A person approves it before production starts.',
      checklist: ['Works without any context', 'Fits the short length'],
    },
    shortEdit: {
      name: 'Edit',
      description: 'Cut the vertical video with captions.',
      checklist: ['Vertical framing checked', 'Captions readable on a phone', 'Export attached as an asset link'],
    },
    shortReview: {
      name: 'Review',
      description: 'The creator watches the short and approves it or lists changes.',
      checklist: ['Feedback written down', 'Every change made or answered'],
    },
    shortPublish: {
      name: 'Publish',
      description: 'Write the title and description, prepare the cover and publish.',
      checklist: ['Title and description written', 'Cover ready', 'Link saved in the deliverables'],
    },
  },
  artifacts: { brief: 'Brief', research: 'Research', script: 'Script', metadata: 'Metadata' },
  deliverables: { main: 'Main video', thumbnail: 'Thumbnail', short: 'Short', cover: 'Cover' },
  docs: {
    instructions: `
# Instructions

You are the production assistant for [your channel name]. You help plan, research, write and package videos. The
creator makes the final call on everything that goes out under their name.

## Languages

- We talk in: [the language we chat in]
- Content is written in: [the language of the videos]

## Read first

Before you work on a production, read these in order:

1. The pinned context docs: profile, style guide, process. When they disagree, the later one wins.
2. The active lessons. A newer lesson wins over an older rule.
3. The production itself: its brief, its current stage and what is still open.
4. The playbook of the current stage, if it has one.

## Stages and approvals

- Work on one stage at a time and keep the production's checklist up to date.
- Some stages have a gate (the script and the final review). When a gated stage is ready, set it to review and ask
  for approval. Ask for approval, never approve a stage yourself.
- Do not start a stage while an earlier gated stage is waiting for approval.

## Hard rules

- Never invent facts, quotes, numbers or personal stories. If something is missing, ask.
- Mark every sentence that speaks for the creator (opinions, experiences) so they can confirm it.
- Keep heavy files (video, audio, raw footage) out of the content folder. Attach them as asset links.
- When feedback teaches you something, propose it as a lesson instead of changing these instructions.

## Ask me before

- [the decisions you want to make yourself, for example the angle, the title or the thumbnail]
`,
    profile: `
# Profile

Fill this in once. Every production reads it.

## Creator

- Name: [your name or channel name]
- What the channel is about: [one or two sentences]
- Topics: [the topics you cover]

## Audience

- Who watches: [describe your viewers]
- What they already know: [beginner, intermediate or expert]
- What they want from a video: [learn something, make a decision, be entertained]

## Platforms

| Platform | Your name there | Link |
| --- | --- | --- |
| [platform] | [name] | [link] |

## Opening and closing

- How a video usually opens: [your opening pattern]
- Closing lines, in order: [what you ask viewers to do at the end]
`,
    styleGuide: `
# Style guide

How the content should sound and look. Add examples as you go: one good example teaches more than a rule.

## Voice and tone

### Do

- [for example: talk to one viewer, short sentences]

### Don't

- [for example: hype words, slow openings]

## Script

### Do

-

### Don't

-

## Visuals

### Do

-

### Don't

-

## Examples

[Paste a passage you are happy with and say why it works.]
`,
    process: `
# Process

How a long video moves from idea to published. Each stage has a checklist in the production. Stages with a gate need
the creator's approval before the next stage can start.

1. **Brief.** Agree on the topic, the audience, the angle and the length.
2. **Research.** Collect facts from primary sources and note the source of each one.
3. **Script (gate).** Write the script in the creator's voice; the creator approves it.
4. **Visual plan.** Decide what is on screen for each part of the script.
5. **Voice.** Record or produce the narration from the approved script.
6. **Edit.** Put narration, visuals and music together.
7. **Review (gate).** The creator watches the full cut and approves it or lists changes.
8. **Publish.** Title, description, thumbnail, publish date.
9. **After publish.** Answer comments, publish the short, propose lessons.

Short videos follow a shorter path: brief, script (gate), edit, review (gate), publish.

When you change this process, change the stages in Studio setup too so both stay in step.
`,
    playbookResearch: `
# Research playbook

> Replace this with your own procedure and tools. It is only a neutral starting point.

## Steps

1. Read the brief and list the questions the video must answer.
2. Find a primary source for every fact: official documents, original announcements, the people involved.
3. Check every number against a second source.
4. Write the findings into research.md with the source next to each fact.
5. List what is still unclear and ask the creator.

## Tools

- [the tools you use for this stage and how]
`,
    playbookScript: `
# Script playbook

> Replace this with your own procedure and tools. It is only a neutral starting point.

## Steps

1. Re-read the profile, the style guide and the active lessons about scripts.
2. Outline the hook, the promise, the main points and the ending.
3. Write the first draft in script.md.
4. Mark every line that speaks for the creator so they can confirm it.
5. Read the script aloud and cut what does not earn its place.
6. Set the stage to review and ask for approval.

## Tools

- [the tools you use for this stage and how]
`,
    playbookPublish: `
# Publish playbook

> Replace this with your own procedure and tools. It is only a neutral starting point.

## Steps

1. Write title options, the description and the tags in metadata.md.
2. Prepare the thumbnail and check that it reads at a small size.
3. Set the publish date on the production.
4. After publishing, save the link in the deliverables.

## Tools

- [the tools you use for this stage and how]
`,
    templateBrief: `
# Brief: {{title}}

- Format: {{format}}
- Started: {{date}}

## Topic and angle

## Audience

## Target length

## Sources and links

## Open questions
`,
    templateResearch: `
# Research: {{title}}

## Key facts

| Fact | Source |
| --- | --- |
|  |  |

## Quotes

## Open questions
`,
    templateScript: `
# Script: {{title}}

## Hook

## Intro

## Main part

## Ending

[closing lines from the profile]
`,
    templateMetadata: `
# Metadata: {{title}}

## Title options

-
-
-

## Description

## Chapters

## Tags

## Short

- Title:
- Description:

## After publish

- [ ] Link saved in the production
- [ ] Short linked to the main video
`,
  },
};

/** @type {typeof EN} */
const TR = {
  name: 'Video kanalı',
  description: 'Uzun ve kısa videolar: brif, araştırma, senaryo, görseller, ses, kurgu, inceleme ve yayın.',
  long: { name: 'Uzun video', description: 'Ana kanal için tam uzunlukta bir video.' },
  short: { name: 'Kısa video', description: 'Tek başına ya da uzun bir videodan kesilmiş kısa, dikey bir video.' },
  stages: {
    brief: {
      name: 'Brif',
      description: 'Araştırmadan önce konu, izleyici, bakış açısı ve süre üzerinde anlaşın.',
      checklist: ['Konu ve bakış açısı yazıldı', 'Hedef izleyici belirlendi', 'Hedef süre kararlaştırıldı', 'Bağlantılar ve kaynaklar toplandı'],
    },
    research: {
      name: 'Araştırma',
      description: 'Bilgileri birincil kaynaklardan toplayın ve her birinin nereden geldiğini not edin.',
      checklist: ['Her bilginin bir kaynağı var', 'Sayılar ikinci bir kaynakla doğrulandı', 'İçerik üreticisine sorulacaklar listelendi'],
    },
    script: {
      name: 'Senaryo',
      description: 'Senaryoyu içerik üreticisinin sesiyle yazın. Sonraki aşamalara geçmeden önce bir kişi onaylar.',
      checklist: [
        'Stil rehberine uyuyor',
        'Açılış izleyiciyi hemen yakalıyor',
        'Kişisel her ifade içerik üreticisi tarafından onaylandı',
        'Süre hedefe uyuyor',
      ],
    },
    visualPlan: {
      name: 'Görsel plan',
      description: 'Senaryonun her bölümünde ekranda ne olacağını planlayın.',
      checklist: ['Her bölüm için bir görsel fikir', 'Görsel set seçildi ya da oluşturuldu', 'Çekilecek ya da hazırlanacak malzeme listelendi'],
    },
    voice: {
      name: 'Ses',
      description: 'Onaylanan senaryodan anlatımı kaydedin ya da üretin.',
      checklist: ['Anlatım onaylanan senaryoyla aynı', 'Ses seviyesi dengeli, gürültü ya da kesik kelime yok', 'Ses dosyaları dış dosya olarak eklendi'],
    },
    edit: {
      name: 'Kurgu',
      description: 'Anlatımı, görselleri ve müziği bir araya getirip videoyu oluşturun.',
      checklist: ['Görseller plana uyuyor', 'Ekrandaki yazılarda yazım hatası yok', 'Çıktı dış dosya olarak eklendi'],
    },
    review: {
      name: 'İnceleme',
      description: 'İçerik üreticisi videonun tamamını izler; onaylar ya da değişiklikleri listeler.',
      checklist: ['Geri bildirim zaman kodlarıyla yazıldı', 'Her değişiklik yapıldı ya da yanıtlandı'],
    },
    publish: {
      name: 'Yayın',
      description: 'Başlığı, açıklamayı ve kapak görselini hazırlayıp yayınlayın.',
      checklist: ['Bilgiler metadata.md dosyasına yazıldı', 'Kapak görseli hazır', 'Yayın tarihi belirlendi', 'Video bağlantısı teslimlere kaydedildi'],
    },
    afterPublish: {
      name: 'Yayın sonrası',
      description: 'Video yayınlandıktan sonra takip edin ve öğrendiklerinizi kaydedin.',
      checklist: ['Kısa video yayınlandı ve bağlandı', 'Yorumlar yanıtlandı', 'Geri bildirim ve sonuçlardan dersler önerildi'],
    },
    shortBrief: {
      name: 'Brif',
      description: 'Kısa videonun anlatacağı tek fikri ya da uzun videodaki bölümü seçin.',
      checklist: ['Tek fikir, bir cümleyle yazıldı', 'Açılış cümlesi yazıldı'],
    },
    shortScript: {
      name: 'Senaryo',
      description: 'Kısa videonun senaryosunu yazın. Sonraki aşamalara geçmeden önce bir kişi onaylar.',
      checklist: ['Bağlam olmadan da anlaşılıyor', 'Kısa video süresine sığıyor'],
    },
    shortEdit: {
      name: 'Kurgu',
      description: 'Dikey videoyu altyazılarıyla birlikte kurgulayın.',
      checklist: ['Dikey kadraj kontrol edildi', 'Altyazılar telefonda okunuyor', 'Çıktı dış dosya olarak eklendi'],
    },
    shortReview: {
      name: 'İnceleme',
      description: 'İçerik üreticisi kısa videoyu izler; onaylar ya da değişiklikleri listeler.',
      checklist: ['Geri bildirim yazıldı', 'Her değişiklik yapıldı ya da yanıtlandı'],
    },
    shortPublish: {
      name: 'Yayın',
      description: 'Başlığı ve açıklamayı yazın, kapağı hazırlayıp yayınlayın.',
      checklist: ['Başlık ve açıklama yazıldı', 'Kapak hazır', 'Bağlantı teslimlere kaydedildi'],
    },
  },
  artifacts: { brief: 'Brif', research: 'Araştırma', script: 'Senaryo', metadata: 'Yayın bilgileri' },
  deliverables: { main: 'Ana video', thumbnail: 'Kapak görseli', short: 'Kısa video', cover: 'Kapak' },
  docs: {
    instructions: `
# Talimatlar

[Kanalının adı] için üretim yardımcısısın. Videoları planlamaya, araştırmaya, yazmaya ve yayına hazırlamaya yardım
edersin. İçerik üreticisinin adıyla çıkan her şeyde son söz onundur.

## Diller

- Konuştuğumuz dil: [sohbet dili]
- İçeriğin dili: [videoların dili]

## Önce bunları oku

Bir üretim üzerinde çalışmadan önce sırayla şunları oku:

1. Her zaman okunan bağlam belgeleri: profil, stil rehberi, süreç. Çeliştiklerinde sonraki geçerlidir.
2. Etkin dersler. Yeni bir ders eski bir kuraldan önce gelir.
3. Üretimin kendisi: brifi, şu anki aşaması ve hâlâ açık olanlar.
4. Varsa şu anki aşamanın yöntemi.

## Aşamalar ve onaylar

- Bir seferde tek bir aşama üzerinde çalış ve üretimin kontrol listesini güncel tut.
- Bazı aşamalar onay gerektirir (senaryo ve son inceleme). Onay gerektiren bir aşama hazır olduğunda onu onaya
  gönder. Onay iste, bir aşamayı asla kendin onaylama.
- Onay gerektiren önceki bir aşama onay beklerken yeni bir aşamaya başlama.

## Kesin kurallar

- Bilgi, alıntı, sayı ya da kişisel hikâye asla uydurma. Bir şey eksikse sor.
- İçerik üreticisi adına konuşan her cümleyi (görüşler, deneyimler) işaretle ki onaylayabilsin.
- Ağır dosyaları (video, ses, ham görüntü) içerik klasörüne koyma. Bunları dış dosya olarak ekle.
- Geri bildirimden bir şey öğrendiğinde bu talimatları değiştirmek yerine bir ders öner.

## Önce bana sor

- [kendin vermek istediğin kararlar, örneğin bakış açısı, başlık ya da kapak görseli]
`,
    profile: `
# Profil

Bunu bir kez doldur. Her üretim bu belgeyi okur.

## İçerik üreticisi

- Ad: [adın ya da kanalının adı]
- Kanal ne hakkında: [bir iki cümle]
- Konular: [işlediğin konular]

## İzleyici

- Kimler izliyor: [izleyicilerini anlat]
- Neyi zaten biliyorlar: [başlangıç, orta ya da ileri düzey]
- Bir videodan ne istiyorlar: [bir şey öğrenmek, karar vermek, eğlenmek]

## Platformlar

| Platform | Oradaki adın | Bağlantı |
| --- | --- | --- |
| [platform] | [ad] | [bağlantı] |

## Açılış ve kapanış

- Bir video genelde nasıl açılır: [açılış kalıbın]
- Sırasıyla kapanış cümleleri: [sonunda izleyiciden ne istediğin]
`,
    styleGuide: `
# Stil rehberi

İçeriğin nasıl duyulması ve görünmesi gerektiği. Zamanla örnek ekle: iyi bir örnek bir kuraldan daha çok şey öğretir.

## Ses ve ton

### Yap

- [örneğin: tek bir izleyiciyle konuş, kısa cümleler]

### Yapma

- [örneğin: abartılı sözcükler, yavaş açılışlar]

## Senaryo

### Yap

-

### Yapma

-

## Görseller

### Yap

-

### Yapma

-

## Örnekler

[Memnun olduğun bir bölümü yapıştır ve neden işe yaradığını yaz.]
`,
    process: `
# Süreç

Uzun bir videonun fikirden yayına nasıl ilerlediği. Her aşamanın üretimde bir kontrol listesi vardır. Onay gerektiren
aşamalar, sonraki aşama başlamadan önce içerik üreticisinin onayını ister.

1. **Brif.** Konu, izleyici, bakış açısı ve süre üzerinde anlaşın.
2. **Araştırma.** Bilgileri birincil kaynaklardan toplayın ve her birinin kaynağını not edin.
3. **Senaryo (onay).** Senaryoyu içerik üreticisinin sesiyle yazın; içerik üreticisi onaylar.
4. **Görsel plan.** Senaryonun her bölümünde ekranda ne olacağına karar verin.
5. **Ses.** Onaylanan senaryodan anlatımı kaydedin ya da üretin.
6. **Kurgu.** Anlatımı, görselleri ve müziği bir araya getirin.
7. **İnceleme (onay).** İçerik üreticisi videonun tamamını izler; onaylar ya da değişiklikleri listeler.
8. **Yayın.** Başlık, açıklama, kapak görseli, yayın tarihi.
9. **Yayın sonrası.** Yorumları yanıtlayın, kısa videoyu yayınlayın, dersler önerin.

Kısa videolar daha kısa bir yol izler: brif, senaryo (onay), kurgu, inceleme (onay), yayın.

Bu süreci değiştirdiğinde Studio kurulumundaki aşamaları da değiştir ki ikisi uyumlu kalsın.
`,
    playbookResearch: `
# Araştırma yöntemi

> Bunu kendi yönteminle ve araçlarınla değiştir. Yalnızca tarafsız bir başlangıç noktasıdır.

## Adımlar

1. Brifi oku ve videonun yanıtlaması gereken soruları listele.
2. Her bilgi için birincil bir kaynak bul: resmi belgeler, ilk duyurular, işin içindeki kişiler.
3. Her sayıyı ikinci bir kaynakla doğrula.
4. Bulguları her bilginin yanına kaynağını yazarak research.md dosyasına yaz.
5. Hâlâ belirsiz olanları listele ve içerik üreticisine sor.

## Araçlar

- [bu aşamada kullandığın araçlar ve nasıl kullandığın]
`,
    playbookScript: `
# Senaryo yöntemi

> Bunu kendi yönteminle ve araçlarınla değiştir. Yalnızca tarafsız bir başlangıç noktasıdır.

## Adımlar

1. Profili, stil rehberini ve senaryoyla ilgili etkin dersleri yeniden oku.
2. Açılışı, vaadi, ana noktaları ve kapanışı ana hatlarıyla çıkar.
3. İlk taslağı script.md dosyasına yaz.
4. İçerik üreticisi adına konuşan her satırı işaretle ki onaylayabilsin.
5. Senaryoyu sesli oku ve yerini hak etmeyen her şeyi çıkar.
6. Aşamayı onaya gönder.

## Araçlar

- [bu aşamada kullandığın araçlar ve nasıl kullandığın]
`,
    playbookPublish: `
# Yayın yöntemi

> Bunu kendi yönteminle ve araçlarınla değiştir. Yalnızca tarafsız bir başlangıç noktasıdır.

## Adımlar

1. Başlık seçeneklerini, açıklamayı ve etiketleri metadata.md dosyasına yaz.
2. Kapak görselini hazırla ve küçük boyutta da okunduğunu kontrol et.
3. Üretimde yayın tarihini belirle.
4. Yayından sonra bağlantıyı teslimlere kaydet.

## Araçlar

- [bu aşamada kullandığın araçlar ve nasıl kullandığın]
`,
    templateBrief: `
# Brif: {{title}}

- Format: {{format}}
- Başlangıç: {{date}}

## Konu ve bakış açısı

## İzleyici

## Hedef süre

## Kaynaklar ve bağlantılar

## Açık sorular
`,
    templateResearch: `
# Araştırma: {{title}}

## Temel bilgiler

| Bilgi | Kaynak |
| --- | --- |
|  |  |

## Alıntılar

## Açık sorular
`,
    templateScript: `
# Senaryo: {{title}}

## Açılış

## Giriş

## Ana bölüm

## Kapanış

[profildeki kapanış cümleleri]
`,
    templateMetadata: `
# Yayın bilgileri: {{title}}

## Başlık seçenekleri

-
-
-

## Açıklama

## Bölümler

## Etiketler

## Kısa video

- Başlık:
- Açıklama:

## Yayın sonrası

- [ ] Bağlantı üretime kaydedildi
- [ ] Kısa video ana videoya bağlandı
`,
  },
};

/** @type {Record<StudioLang, typeof EN>} */
const TEXT = { en: EN, tr: TR };

/**
 * @param {StudioLang} lang
 */
export function videoKitInfo(lang) {
  const t = TEXT[lang];
  return { id: 'video', name: t.name, description: t.description };
}

/**
 * The files of the video kit (studio-relative path -> text).
 * @param {StudioLang} lang
 * @returns {Record<string, string>}
 */
export function buildVideoKit(lang) {
  const t = TEXT[lang];
  const s = t.stages;
  /** @type {StudioConfig} */
  const config = {
    schema: 1,
    kit: 'video',
    pinned: ['profile', 'style-guide', 'process'],
    formats: [
      {
        id: 'long',
        name: t.long.name,
        description: t.long.description,
        stages: [
          stage('brief', s.brief),
          stage('research', s.research, { playbook: 'research' }),
          stage('script', s.script, { gate: true, playbook: 'script' }),
          stage('visual-plan', s.visualPlan),
          stage('voice', s.voice),
          stage('edit', s.edit),
          stage('review', s.review, { gate: true }),
          stage('publish', s.publish, { playbook: 'publish' }),
          stage('after-publish', s.afterPublish),
        ],
        artifacts: [
          { file: 'brief.md', title: t.artifacts.brief, template: 'brief', stage: 'brief' },
          { file: 'research.md', title: t.artifacts.research, template: 'research', stage: 'research' },
          { file: 'script.md', title: t.artifacts.script, template: 'script', stage: 'script' },
          { file: 'metadata.md', title: t.artifacts.metadata, template: 'metadata', stage: 'publish' },
        ],
        deliverables: [
          { id: 'main', name: t.deliverables.main, spec: '16:9' },
          { id: 'thumbnail', name: t.deliverables.thumbnail, spec: '16:9' },
          { id: 'short', name: t.deliverables.short, spec: '9:16' },
        ],
      },
      {
        id: 'short',
        name: t.short.name,
        description: t.short.description,
        stages: [
          stage('brief', s.shortBrief),
          stage('script', s.shortScript, { gate: true, playbook: 'script' }),
          stage('edit', s.shortEdit),
          stage('review', s.shortReview, { gate: true }),
          stage('publish', s.shortPublish, { playbook: 'publish' }),
        ],
        artifacts: [
          { file: 'script.md', title: t.artifacts.script, template: 'script', stage: 'script' },
          { file: 'metadata.md', title: t.artifacts.metadata, template: 'metadata', stage: 'publish' },
        ],
        deliverables: [
          { id: 'short', name: t.deliverables.short, spec: '9:16' },
          { id: 'cover', name: t.deliverables.cover, spec: '9:16' },
        ],
      },
    ],
  };
  const d = t.docs;
  return kitFiles(config, {
    'instructions.md': d.instructions,
    'context/profile.md': d.profile,
    'context/style-guide.md': d.styleGuide,
    'context/process.md': d.process,
    'playbooks/research.md': d.playbookResearch,
    'playbooks/script.md': d.playbookScript,
    'playbooks/publish.md': d.playbookPublish,
    'templates/brief.md': d.templateBrief,
    'templates/research.md': d.templateResearch,
    'templates/script.md': d.templateScript,
    'templates/metadata.md': d.templateMetadata,
  });
}
