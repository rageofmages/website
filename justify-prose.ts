import { materializeRichInlineLineRange, prepareRichInline, walkRichInlineLineRanges } from '@chenglou/pretext/rich-inline';

const inlineText = 'a, abbr, code, del, em, kbd, mark, small, strong, sub, sup';

function proseText(text: string) {
  return text.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
}

function prepareBlock(block: HTMLElement) {
  const nodes = [...block.childNodes];
  const source = proseText(block.textContent ?? '');
  if (!source || source.includes('\u00AD') || block.closest('table, figcaption')) return;

  // Keep each inline element whole so a line break never splits a link or its focus target.
  if (nodes.some((node) => !(node instanceof Text) && (
    !(node instanceof HTMLElement) || !node.matches(inlineText) ||
    node.childElementCount > 0 || !node.textContent?.trim()
  ))) return;

  const prepared = prepareRichInline(nodes.map((node) => {
    const element = node instanceof HTMLElement ? node : block;
    const { fontStyle, fontWeight, fontSize, fontFamily, letterSpacing } = getComputedStyle(element);
    return {
      text: node.textContent ?? '',
      font: `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`,
      letterSpacing: Number.parseFloat(letterSpacing) || 0,
      break: node instanceof HTMLElement ? 'never' : 'normal',
    };
  }));
  return { nodes, source, prepared };
}

function renderBlock(block: HTMLElement, data: NonNullable<ReturnType<typeof prepareBlock>>, width: number) {
  const { nodes, source, prepared } = data;
  const rows: Array<Array<string | HTMLElement>> = [];
  let fits = true;
  walkRichInlineLineRanges(prepared, width, (range) => {
    fits &&= range.width <= width;
    const { fragments } = materializeRichInlineLineRange(prepared, range);
    rows.push(fragments.flatMap(({ itemIndex, gapBefore, text }) => {
      const node = nodes[itemIndex];
      return [...(gapBefore > 0 ? [' '] : []), node instanceof HTMLElement ? node : text];
    }));
  });

  const active = block.contains(document.activeElement) ? document.activeElement : null;
  const rendered = block.classList.contains('pretext-block');
  const text = rows.map((row) => row.map((part) => typeof part === 'string' ? part : part.textContent).join('')).join(' ');
  // Keep the original browser flow when the computed lines cannot fit or preserve the text.
  if (fits && proseText(text) === source) {
    const body = document.createDocumentFragment();
    const lines = rows.map((row) => {
      const line = document.createElement('span');
      line.className = 'pretext-line';
      line.append(...row);
      if (body.childNodes.length) body.append(' ');
      body.append(line);
      return line;
    });
    block.classList.add('pretext-block');
    block.replaceChildren(body);
    fits = lines.every((line) => line.scrollWidth <= line.clientWidth);
    if (!fits) {
      block.replaceChildren(...nodes);
      block.classList.remove('pretext-block');
    }
  } else if (rendered) {
    block.replaceChildren(...nodes);
    block.classList.remove('pretext-block');
  }
  if (active instanceof HTMLElement && document.activeElement !== active) active.focus({ preventScroll: true });
}

await document.fonts.ready;

const observer = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) {
    if (!(target instanceof HTMLElement)) continue;
    const state = blocks.get(target);
    const width = Math.floor(contentRect.width);
    if (!state || width <= 0 || state.width === width) continue;
    state.width = width;
    requestAnimationFrame(() => {
      if (state.width === width) renderBlock(target, state.data, width);
    });
  }
});
const blocks = new Map<HTMLElement, {
  data: NonNullable<ReturnType<typeof prepareBlock>>;
  width: number;
}>();
for (const block of document.querySelectorAll<HTMLElement>('.prose p, .prose li')) {
  const data = prepareBlock(block);
  if (!data) continue;
  blocks.set(block, { data, width: 0 });
  observer.observe(block);
}
