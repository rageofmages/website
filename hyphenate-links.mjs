import english from 'hyphen/en/index.js';
import russian from 'hyphen/ru/index.js';

const hyphenators = { en: english.hyphenateSync, ru: russian.hyphenateSync };
const proseWord = /^[('"«“‘]*\p{L}+[)'"»”’.,:;!?]*$/u;
const excludedElements = /^(?:code|pre|kbd|samp|h[1-6])$/;

export function hyphenateLinks({ fileURL }) {
  const locale = /\.(en|ru)\.rst$/.exec(fileURL?.pathname ?? '')?.[1];
  const hyphenate = hyphenators[locale];

  return {
    name: 'hyphenate-links',
    text(node, ctx) {
      if (!hyphenate) return;

      let insideLink = false;
      for (let parent = ctx.parent(node); parent?.type === 'element'; parent = ctx.parent(parent)) {
        if (excludedElements.test(parent.tagName)) return;
        if (parent.tagName === 'a') insideLink = true;
      }
      if (!insideLink) return;

      // Process prose words without splitting the tokens used for URLs and paths.
      const text = node.value.replace(/\S+/gu, (token) => proseWord.test(token) ? hyphenate(token) : token);
      if (text !== node.value) ctx.setField(node, 'value', text);
    },
  };
}
