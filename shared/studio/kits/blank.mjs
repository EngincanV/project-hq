// @ts-check
// Starter kit "Blank": one format with four stages (idea, draft, review with a gate, publish) and a short
// instructions file that explains what to write there. For users who want to build their own system.

/** @import { StudioConfig, StudioLang } from '../types.mjs' */

import { kitFiles, stage } from './common.mjs';

const EN = {
  name: 'Blank',
  description: 'One simple pipeline to adapt: idea, draft, review and publish.',
  format: { name: 'Production', description: 'Anything you make, from idea to published.' },
  stages: {
    idea: { name: 'Idea', description: 'Decide what to make and why.' },
    draft: { name: 'Draft', description: 'Make the first version.' },
    review: { name: 'Review', description: 'A person checks the work and approves it before it goes out.' },
    publish: { name: 'Publish', description: 'Release it and save where it went.' },
  },
  instructions: `
# Instructions

This file is what your AI collaborator reads first, every time. Write it like a briefing for a new teammate.

## Who you are working for

[Who you are, what you make and for whom.]

## How we work

[The steps you follow, what "done" means for you, and what the assistant may and may not do alone.]

## Rules

- Never invent facts or personal stories. Ask when something is missing.
- Stages with a gate need my approval: set them to review and ask, never approve them yourself.

## Where to look

- Context docs hold background knowledge (audience, style, process). Pin the ones that must always be read.
- Playbooks hold step-by-step procedures for a stage.
- Templates are the starting text of new productions.
`,
};

/** @type {typeof EN} */
const TR = {
  name: 'Boş',
  description: 'Uyarlaman için basit bir akış: fikir, taslak, inceleme ve yayın.',
  format: { name: 'Üretim', description: 'Fikirden yayına, ürettiğin her şey.' },
  stages: {
    idea: { name: 'Fikir', description: 'Ne yapacağına ve neden yapacağına karar ver.' },
    draft: { name: 'Taslak', description: 'İlk sürümü hazırla.' },
    review: { name: 'İnceleme', description: 'Bir kişi işi kontrol eder ve yayından önce onaylar.' },
    publish: { name: 'Yayın', description: 'Yayınla ve nereye gittiğini kaydet.' },
  },
  instructions: `
# Talimatlar

Bu dosya, yapay zekâ yardımcının her seferinde ilk okuduğu belgedir. Yeni bir ekip arkadaşına verilen bir
brif gibi yaz.

## Kimin için çalışıyorsun

[Kim olduğun, ne ürettiğin ve kimin için ürettiğin.]

## Nasıl çalışıyoruz

[İzlediğin adımlar, senin için "bitti"nin ne demek olduğu ve yardımcının tek başına neleri yapıp neleri yapamayacağı.]

## Kurallar

- Bilgi ya da kişisel hikâye asla uydurma. Bir şey eksikse sor.
- Onay gerektiren aşamalar benim onayımı ister: onları onaya gönder ve sor, asla kendin onaylama.

## Nereye bakmalı

- Bağlam belgeleri arka plan bilgisini tutar (izleyici, stil, süreç). Her zaman okunması gerekenleri "Her zaman oku" ile işaretle.
- Yöntemler bir aşamanın adım adım nasıl yapılacağını tutar.
- Şablonlar yeni üretimlerin başlangıç metnidir.
`,
};

/** @type {Record<StudioLang, typeof EN>} */
const TEXT = { en: EN, tr: TR };

/**
 * @param {StudioLang} lang
 */
export function blankKitInfo(lang) {
  const t = TEXT[lang];
  return { id: 'blank', name: t.name, description: t.description };
}

/**
 * The files of the blank kit (studio-relative path -> text).
 * @param {StudioLang} lang
 * @returns {Record<string, string>}
 */
export function buildBlankKit(lang) {
  const t = TEXT[lang];
  const s = t.stages;
  /** @type {StudioConfig} */
  const config = {
    schema: 1,
    kit: 'blank',
    formats: [
      {
        id: 'production',
        name: t.format.name,
        description: t.format.description,
        stages: [
          stage('idea', s.idea),
          stage('draft', s.draft),
          stage('review', s.review, { gate: true }),
          stage('publish', s.publish),
        ],
      },
    ],
  };
  return kitFiles(config, { 'instructions.md': t.instructions });
}
