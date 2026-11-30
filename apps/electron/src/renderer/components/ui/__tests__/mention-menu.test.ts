/**
 * Tests for mention menu @ trigger detection
 *
 * The isValidMentionTrigger function determines when typing @ should open
 * the mention menu vs when it's part of an email address or other text.
 */

import { describe, it, expect, mock, beforeAll } from 'bun:test';

// mention-menu.tsx transitively imports pdfjs-dist via renderer component chain.
// Vite's ?url suffix isn't supported by bun — mock before dynamic import.
mock.module('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: '' }));
mock.module('pdfjs-dist', () => ({ GlobalWorkerOptions: { workerSrc: '' }, getDocument: () => ({}) }));

let isValidMentionTrigger: (text: string, position: number) => boolean;
let MENTION_QUERY_REGEX: RegExp;
let isDismissedMention: (
  dismissed: { atStart: number; queryLength: number } | null,
  atStart: number,
  filterText: string
) => boolean;

beforeAll(async () => {
  const mod = await import('../mention-menu');
  isValidMentionTrigger = mod.isValidMentionTrigger;
  MENTION_QUERY_REGEX = mod.MENTION_QUERY_REGEX;
  isDismissedMention = mod.isDismissedMention;
});

describe('isValidMentionTrigger', () => {
  describe('valid triggers (should open menu)', () => {
    it('returns true when @ is at the start of input', () => {
      expect(isValidMentionTrigger('@', 0)).toBe(true);
      expect(isValidMentionTrigger('@skill', 0)).toBe(true);
    });

    it('returns true when @ is preceded by a space', () => {
      expect(isValidMentionTrigger('hello @', 6)).toBe(true);
      expect(isValidMentionTrigger('hello @skill', 6)).toBe(true);
      expect(isValidMentionTrigger('use @mention here', 4)).toBe(true);
    });

    it('returns true when @ is preceded by a tab', () => {
      expect(isValidMentionTrigger('hello\t@', 6)).toBe(true);
      expect(isValidMentionTrigger('\t@skill', 1)).toBe(true);
    });

    it('returns true when @ is preceded by a newline', () => {
      expect(isValidMentionTrigger('hello\n@', 6)).toBe(true);
      expect(isValidMentionTrigger('line1\nline2\n@skill', 12)).toBe(true);
    });

    it('returns true when @ is preceded by carriage return', () => {
      expect(isValidMentionTrigger('hello\r@', 6)).toBe(true);
      expect(isValidMentionTrigger('hello\r\n@', 7)).toBe(true);
    });

    it('returns true when @ is preceded by multiple whitespace chars', () => {
      expect(isValidMentionTrigger('hello   @', 8)).toBe(true);
      expect(isValidMentionTrigger('hello\n\n@', 7)).toBe(true);
    });

    it('returns true when @ is preceded by opening parenthesis', () => {
      expect(isValidMentionTrigger('(@', 1)).toBe(true);
      expect(isValidMentionTrigger('use (@skill)', 5)).toBe(true);
      expect(isValidMentionTrigger('call(@mention', 5)).toBe(true);
    });

    it('returns true when @ is preceded by double quote', () => {
      expect(isValidMentionTrigger('"@', 1)).toBe(true);
      expect(isValidMentionTrigger('say "@skill"', 5)).toBe(true);
    });

    it('returns true when @ is preceded by single quote', () => {
      expect(isValidMentionTrigger("'@", 1)).toBe(true);
      expect(isValidMentionTrigger("use '@skill'", 5)).toBe(true);
    });

    it('returns true when @ is preceded by a CJK character', () => {
      // Chinese is written without spaces, so `见@文件` must open the menu.
      expect(isValidMentionTrigger('见@', 1)).toBe(true);
      expect(isValidMentionTrigger('见@报告.md', 1)).toBe(true);
      expect(isValidMentionTrigger('帮我总结一下@项目计划.md', 6)).toBe(true);
    });
  });

  describe('invalid triggers (should NOT open menu)', () => {
    it('returns false for email addresses', () => {
      // test@example.com - @ at position 4
      expect(isValidMentionTrigger('test@', 4)).toBe(false);
      expect(isValidMentionTrigger('test@example', 4)).toBe(false);
      expect(isValidMentionTrigger('user@domain.com', 4)).toBe(false);
    });

    it('returns false when @ is preceded by letters', () => {
      expect(isValidMentionTrigger('hello@', 5)).toBe(false);
      expect(isValidMentionTrigger('contact@support', 7)).toBe(false);
    });

    it('returns false when @ is preceded by numbers', () => {
      expect(isValidMentionTrigger('user123@', 7)).toBe(false);
      expect(isValidMentionTrigger('99@bottles', 2)).toBe(false);
    });

    it('returns false when @ is preceded by other punctuation (not quotes/parens)', () => {
      expect(isValidMentionTrigger('hello.@', 6)).toBe(false);
      expect(isValidMentionTrigger('test-@user', 5)).toBe(false);
      expect(isValidMentionTrigger('foo_@bar', 4)).toBe(false);
      expect(isValidMentionTrigger('end)@start', 4)).toBe(false); // closing paren is not allowed
    });

    it('returns false for negative position', () => {
      expect(isValidMentionTrigger('test', -1)).toBe(false);
      expect(isValidMentionTrigger('@test', -1)).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('handles empty string', () => {
      expect(isValidMentionTrigger('', 0)).toBe(true); // @ would be at start
      expect(isValidMentionTrigger('', -1)).toBe(false);
    });

    it('handles unicode whitespace', () => {
      // Non-breaking space (U+00A0) - treated as whitespace by \s
      expect(isValidMentionTrigger('hello\u00A0@', 6)).toBe(true);
    });

    it('handles position at end of string', () => {
      const text = 'hello ';
      expect(isValidMentionTrigger(text, text.length)).toBe(true); // space before
    });

    it('handles multiple @ symbols - checks specific position', () => {
      // "user@test @skill" - first @ is invalid (after 'r'), second is valid (after space)
      expect(isValidMentionTrigger('user@test @', 4)).toBe(false);  // first @
      expect(isValidMentionTrigger('user@test @', 10)).toBe(true); // second @
    });
  });
});

describe('MENTION_QUERY_REGEX (query captured after @)', () => {
  it('captures an ASCII query', () => {
    expect(MENTION_QUERY_REGEX.exec('@app')?.[1]).toBe('app');
    expect(MENTION_QUERY_REGEX.exec('@src/main.ts')?.[1]).toBe('src/main.ts');
  });

  it('stops at whitespace — a space ends the mention token', () => {
    // This is what lets a space close the menu: with the space inside the token, the
    // menu stayed open on a query that could never match anything.
    expect(MENTION_QUERY_REGEX.exec('@app availability.md')).toBeNull();
    expect(MENTION_QUERY_REGEX.exec('@ ')).toBeNull();
    expect(MENTION_QUERY_REGEX.exec('@app ')).toBeNull();
  });

  it('captures a Chinese query', () => {
    // Without CJK in the character class the whole match fails, so the menu closes.
    expect(MENTION_QUERY_REGEX.exec('@项目计划')?.[1]).toBe('项目计划');
    expect(MENTION_QUERY_REGEX.exec('@项目计划.md')?.[1]).toBe('项目计划.md');
    expect(MENTION_QUERY_REGEX.exec('帮我看看@报告')?.[1]).toBe('报告');
  });
});

describe('isDismissedMention', () => {
  it('keeps the menu closed while the same token only grows', () => {
    const dismissed = { atStart: 0, queryLength: 2 };
    expect(isDismissedMention(dismissed, 0, 'ap')).toBe(true);
    expect(isDismissedMention(dismissed, 0, 'app')).toBe(true);
    expect(isDismissedMention(dismissed, 0, 'application')).toBe(true);
  });

  it('opens again once the caret goes back into the token', () => {
    const dismissed = { atStart: 0, queryLength: 4 };
    expect(isDismissedMention(dismissed, 0, 'app')).toBe(false);
    expect(isDismissedMention(dismissed, 0, '')).toBe(false);
  });

  it('opens again for a different @', () => {
    expect(isDismissedMention({ atStart: 0, queryLength: 2 }, 9, 'query')).toBe(false);
  });

  it('does not ignore anything without a dismissal', () => {
    expect(isDismissedMention(null, 0, 'anything')).toBe(false);
  });
});
