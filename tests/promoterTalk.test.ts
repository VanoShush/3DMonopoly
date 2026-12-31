import { describe, expect, it } from 'vitest';
import {
  CHIEF_PROMOTER_ID,
  CHIEF_PROMOTER_NAME,
  chiefPromoterDialogue,
} from '../src/data/promoterTalk';

describe('chiefPromoterDialogue', () => {
  it('вступление представляет Гошу и показывает меню тем с прощанием', () => {
    const intro = chiefPromoterDialogue();
    expect(CHIEF_PROMOTER_ID).toBe('promoter_chief');
    expect(CHIEF_PROMOTER_NAME).toBe('Гоша');
    expect(intro.speaker).toBe('Гоша');
    expect(intro.lines).toHaveLength(1);
    expect(intro.lines[0]).toContain('старший промоутер');
    expect(intro.lineIndex).toBe(0);
    expect(intro.choices?.map((c) => c.id)).toEqual([
      'chief:about',
      'chief:pay',
      'chief:invite',
      'chief:ads',
      'chief:bye',
    ]);
  });

  it.each([
    ['about', ['75%', '6', 'один бизнес']],
    ['pay', ['$150', '12%', '~$1250']],
    ['invite', ['пяти', '45%']],
    ['ads', ['+35%', '+20%']],
  ] as const)('тема %s содержит ключевые цифры и возвращает в меню', (topic, tokens) => {
    const dialogue = chiefPromoterDialogue(topic);
    expect(dialogue.speaker).toBe('Гоша');
    const text = dialogue.lines.join(' ');
    for (const token of tokens) {
      expect(text, `тема ${topic} должна содержать «${token}»`).toContain(token);
    }
    expect(dialogue.choices?.map((c) => c.id)).toEqual(['chief:menu', 'chief:bye']);
  });

  it('неизвестная тема возвращает вступление с меню', () => {
    for (const topic of [undefined, '', 'menu', 'unknown']) {
      const dialogue = chiefPromoterDialogue(topic);
      expect(dialogue.lines[0]).toContain('старший промоутер');
      expect(dialogue.choices?.map((c) => c.id)).toEqual([
        'chief:about',
        'chief:pay',
        'chief:invite',
        'chief:ads',
        'chief:bye',
      ]);
    }
  });
});
