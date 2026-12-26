const directivePattern = /^\.\.[ \t]+(human|monster|material|quality)-characteristics::[ \t]*(?:\r?\n)?$/;
const optionPattern = /^[ \t]+:[^:\r\n]+:(?:[ \t]+[^\r\n]*)?(?:\r?\n)?$/;
const blankLine = /^[ \t]*(?:\r?\n)?$/;

export interface InlineCharacteristics {
  kind: 'human' | 'monster' | 'material' | 'quality';
  yaml: string;
  line: number;
}

interface Directive {
  kind: InlineCharacteristics['kind'];
  start: number;
  bodyStart: number;
  bodyEnd: number;
  end: number;
  reference?: string;
}

function indentation(line: string): number {
  let width = 0;
  for (const character of line) {
    if (character === ' ') width += 1;
    else if (character === '\t') width += 8 - width % 8;
    else break;
  }
  return width;
}

function dedent(lines: string[]): string {
  const width = Math.min(...lines.filter((line) => !blankLine.test(line)).map(indentation));
  return lines.map((line) => {
    let columns = 0;
    let index = 0;
    while (columns < width) {
      if (line[index] === ' ') columns += 1;
      else if (line[index] === '\t') columns += 8 - columns % 8;
      else break;
      index += 1;
    }
    return ' '.repeat(Math.max(0, columns - width)) + line.slice(index);
  }).join('');
}

// RST also permits quoted literal blocks whose lines start with punctuation.
function inQuotedLiteral(lines: string[], start: number): boolean {
  let previous = start - 1;
  while (lines[previous]?.startsWith('.')) previous -= 1;
  if (previous < 0 || !blankLine.test(lines[previous])) return false;
  while (previous >= 0 && blankLine.test(lines[previous])) previous -= 1;
  const introducer = lines[previous]?.trim();
  return !!introducer && introducer.endsWith('::') && !introducer.startsWith('.. ');
}

export function prepareInlineCharacteristics(
  source: string,
  filePath: string,
): { source: string; sources: ReadonlyMap<string, InlineCharacteristics> } {
  const lines = source.split(/(?<=\n)/);
  const directives: Directive[] = [];
  const sources = new Map<string, InlineCharacteristics>();
  const references = new Map<InlineCharacteristics['kind'], string[]>();
  let nextReference = 0;

  for (let start = 0; start < lines.length; start += 1) {
    const match = directivePattern.exec(lines[start]);
    if (!match || inQuotedLiteral(lines, start)) continue;

    let end = start + 1;
    while (end < lines.length && (blankLine.test(lines[end]) || indentation(lines[end]) > 0)) end += 1;
    let bodyStart = start + 1;
    while (bodyStart < end && optionPattern.test(lines[bodyStart])) {
      const optionIndentation = indentation(lines[bodyStart]);
      bodyStart += 1;
      while (bodyStart < end && !blankLine.test(lines[bodyStart]) &&
             indentation(lines[bodyStart]) > optionIndentation) {
        bodyStart += 1;
      }
    }
    while (bodyStart < end && blankLine.test(lines[bodyStart])) bodyStart += 1;

    let bodyEnd = end;
    while (bodyEnd > bodyStart && blankLine.test(lines[bodyEnd - 1])) bodyEnd -= 1;
    const kind = match[1] as InlineCharacteristics['kind'];
    const directive: Directive = { kind, start, bodyStart, bodyEnd, end };
    if (bodyStart < bodyEnd) {
      let reference: string;
      do {
        reference = `atlasInlineYaml${nextReference++}`;
      } while (source.includes(reference));
      directive.reference = reference;
      sources.set(reference, { kind, yaml: dedent(lines.slice(bodyStart, end)), line: start + 1 });
      const candidates = references.get(kind) ?? [];
      candidates.push(reference);
      references.set(kind, candidates);
    }
    directives.push(directive);
    start = end - 1;
  }

  let nextLine = 0;
  const output: string[] = [];
  for (const directive of directives) {
    const { kind, start, bodyStart, bodyEnd, end } = directive;
    const candidates = references.get(kind) ?? [];
    if (directive.reference === undefined && candidates.length !== 1) {
      throw new Error(
        `${filePath}:${start + 1}: Empty inline ${kind}-characteristics directive requires exactly one ` +
        `inline YAML body of the same kind on this page (found ${candidates.length}).`,
      );
    }
    const reference = directive.reference ?? candidates[0];
    output.push(lines.slice(nextLine, start).join(''));
    output.push(lines[start].replace('::', `:: ${reference}`));
    output.push(lines.slice(start + 1, bodyStart).join(''));
    output.push(lines.slice(bodyEnd, end).join(''));
    nextLine = end;
  }
  output.push(lines.slice(nextLine).join(''));
  return { source: output.join(''), sources };
}
