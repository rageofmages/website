import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { SiteLocale } from './site.mjs';
import { renderWidget, widgetNames, type WidgetName } from './widgets';

const directivePattern = new RegExp(
  String.raw`^\.\.[ \t]+(${widgetNames.join('|')})::([^\r\n]*)(?:\r?\n)?$`,
);
const sidecarPattern = /^(?:\.\/)?([^/\\\0]+\.yaml)$/;
const optionPattern = /^[ \t]+:([^:\r\n]+):(?:[ \t]+([^\r\n]*))?(?:\r?\n)?$/;
const blankLine = /^[ \t]*(?:\r?\n)?$/;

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

export async function renderWidgetDirectives(source: string, filePath: string, locale: SiteLocale): Promise<string> {
  const lines = source.split(/(?<=\n)/);
  const output: string[] = [];
  let nextLine = 0;

  for (let start = 0; start < lines.length; start += 1) {
    const match = directivePattern.exec(lines[start]);
    if (!match || inQuotedLiteral(lines, start)) continue;

    const name = match[1] as WidgetName;
    const location = `${filePath}:${start + 1}`;
    const argument = match[2].trim();
    const filename = argument ? sidecarPattern.exec(argument)?.[1] : undefined;
    if (argument && filename === undefined) {
      throw new Error(`${location}: ${name} expects a YAML filename in the same folder.`);
    }

    let next = start + 1;
    while (next < lines.length && (blankLine.test(lines[next]) || indentation(lines[next]) > 0)) next += 1;
    let end = next;
    while (end > start + 1 && blankLine.test(lines[end - 1])) end -= 1;

    let bodyStart = start + 1;
    let type: string | undefined;
    while (bodyStart < end) {
      const option = optionPattern.exec(lines[bodyStart]);
      if (!option) break;
      const optionLocation = `${filePath}:${bodyStart + 1}`;
      if (option[1] !== 'type') throw new Error(`${optionLocation}: Unknown option :${option[1]}: for ${name}.`);
      if (type !== undefined) throw new Error(`${optionLocation}: Duplicate :type: option for ${name}.`);
      type = option[2]?.trim();
      if (!type) throw new Error(`${optionLocation}: The :type: option for ${name} requires a value.`);
      const optionIndentation = indentation(lines[bodyStart]);
      bodyStart += 1;
      if (bodyStart < end && !blankLine.test(lines[bodyStart]) &&
          indentation(lines[bodyStart]) > optionIndentation) {
        throw new Error(`${filePath}:${bodyStart + 1}: The :type: option for ${name} takes a single line.`);
      }
    }
    while (bodyStart < end && blankLine.test(lines[bodyStart])) bodyStart += 1;

    if ((bodyStart < end) === (filename !== undefined)) {
      throw new Error(`${location}: ${name} requires exactly one YAML filename or inline YAML body.`);
    }

    let yaml: string;
    const sidecarPath = filename === undefined ? undefined : join(dirname(filePath), filename);
    if (sidecarPath === undefined) {
      yaml = dedent(lines.slice(bodyStart, end));
    } else {
      try {
        yaml = await readFile(sidecarPath, 'utf8');
      } catch (error) {
        throw new Error(`${location}: Unable to read widget YAML from ${sidecarPath}.`, { cause: error });
      }
    }

    try {
      output.push(lines.slice(nextLine, start).join(''), renderWidget(name, yaml, type, locale));
    } catch (error) {
      const detail = sidecarPath === undefined ? '' : ` using ${sidecarPath}`;
      throw new Error(`${location}: Invalid ${name}${detail}.`, { cause: error });
    }
    nextLine = end;
    start = next - 1;
  }
  output.push(lines.slice(nextLine).join(''));
  return output.join('');
}
