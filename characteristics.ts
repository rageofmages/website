import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'astro/zod';
import { parse as parseYaml } from 'yaml';
import type { InlineCharacteristics } from './inline-characteristics';
import { gameDirectories, type SiteLocale } from './site.mjs';

const weaponTypes = ['blade', 'axe', 'bludgeon', 'pike', 'shooting'] as const;
const schools = ['fire', 'water', 'air', 'earth', 'astral'] as const;
const damageTypes = [...weaponTypes, ...schools] as const;
const integer = z.number().int();
const schoolValues = z.record(z.enum(schools), integer);
const inlineRst = z.string().trim().min(1).transform((rst) => ({ rst }));
const hiddenSchema = z.object({
  id: integer,
  typeId: integer,
  serverId: integer.optional(),
  rotationSpeed: integer,
  attackChargeTime: integer,
  attackRelaxTime: integer,
  dyingTime: integer,
});
const humanHiddenSchema = hiddenSchema.extend({ serverId: integer });
const hiddenFields = hiddenSchema.partial().shape;

const statFields = {
  body: integer,
  agility: integer,
  mind: integer,
  spirit: integer,
  health: integer,
  mana: integer.optional(),
  damage: z.strictObject({
    min: integer,
    max: integer,
    type: z.enum(damageTypes).optional(),
  }).refine(({ min, max }) => min <= max, { message: 'Damage minimum must not exceed its maximum.' }),
  attack: integer.optional(),
  absorption: integer,
  defense: integer,
  vision: z.number(),
  speed: integer,
  notes: inlineRst.optional(),
};

const humanFields = {
  ...statFields,
  ...hiddenFields,
  sex: z.enum(['male', 'female']),
  resistance: schoolValues,
};

const humanSchema = z.discriminatedUnion('class', [
  z.strictObject({
    ...humanFields,
    class: z.literal('warrior'),
    skill: z.record(z.enum(weaponTypes), integer),
  }),
  z.strictObject({
    ...humanFields,
    class: z.literal('mage'),
    skill: schoolValues,
  }),
]);

function regenerationPercentage(fraction: number): number {
  return Math.round(fraction * 1_000_000) / 10_000;
}

const regenerationRate = z.number().nonnegative().lt(1).transform(regenerationPercentage);

const monsterLevelSchema = z.strictObject({
  ...statFields,
  ...hiddenFields,
  level: integer.positive(),
  class: z.enum(['fighter', 'mage']),
  resistance: z.record(z.enum(damageTypes), integer),
  bypassesDefense: z.boolean().optional(),
  isFlying: z.boolean().optional(),
  isHovering: z.boolean().optional(),
  healthRegeneration: regenerationRate.optional(),
  manaRegenerationPerTick: regenerationRate.optional(),
  tokenSize: integer.optional(),
  withdraw: integer.optional(),
  wimpy: integer.optional(),
  seeInvisible: integer.optional(),
  reward: integer.optional(),
  skill: schoolValues.optional(),
});

const monsterSchema = z.strictObject({
  chapter: z.enum(gameDirectories),
  levels: z.array(monsterLevelSchema).min(1).refine(
    (levels) => new Set(levels.map(({ level }) => level)).size === levels.length,
    { message: 'Monster levels must be unique.' },
  ),
});

const multiplier = z.number().nonnegative();
const modifierFields = {
  id: integer.nonnegative(),
  baseValueMultiplier: multiplier,
  weightMultiplier: multiplier,
  damageMultiplier: multiplier,
  attackBonusMultiplier: multiplier,
  defenseMultiplier: multiplier,
  absorptionMultiplier: multiplier,
};
const materialSchema = z.strictObject({ ...modifierFields, baseMagicPower: multiplier });
const qualitySchema = z.strictObject({ ...modifierFields, magicPowerMultiplier: multiplier });

const modifierLabels = {
  baseValueMultiplier: ['Base value', 'Базовая стоимость'],
  weightMultiplier: ['Weight', 'Вес'],
  damageMultiplier: ['Physical damage', 'Физический урон'],
  attackBonusMultiplier: ['Attack bonus', 'Бонус к атаке'],
  defenseMultiplier: ['Defense', 'Защита'],
  absorptionMultiplier: ['Absorption', 'Броня'],
};

const classLabel = ['Class', 'Класс'];
const classNames = {
  fighter: ['Fighter', 'Боец'],
  mage: ['Mage', 'Маг'],
  warrior: ['Warrior', 'Воин'],
};

const sexNames = {
  female: ['Female', 'Женский'],
  male: ['Male', 'Мужской'],
};

const damageNames = {
  blade: ['blade', 'меч'],
  axe: ['axe', 'топор'],
  bludgeon: ['bludgeon', 'дубина'],
  pike: ['pike', 'копьё'],
  shooting: ['shooting', 'стрельба'],
  fire: ['fire', 'огонь'],
  water: ['water', 'вода'],
  air: ['air', 'воздух'],
  earth: ['earth', 'земля'],
  astral: ['astral', 'астрал'],
};

const weaponSkills = {
  blade: ['Blade skill', 'Навык владения мечом'],
  axe: ['Axe skill', 'Навык владения топором'],
  bludgeon: ['Bludgeon skill', 'Навык владения дубиной'],
  pike: ['Pike skill', 'Навык владения копьём'],
  shooting: ['Shooting skill', 'Навык стрельбы'],
};

const magicSkills = {
  fire: ['Fire magic skill', 'Навык магии огня'],
  water: ['Water magic skill', 'Навык магии воды'],
  air: ['Air magic skill', 'Навык магии воздуха'],
  earth: ['Earth magic skill', 'Навык магии земли'],
  astral: ['Astral magic skill', 'Навык магии астрала'],
};

const resistanceLabels = {
  blade: ['Blade resistance', 'Сопротивление мечу'],
  axe: ['Axe resistance', 'Сопротивление топору'],
  bludgeon: ['Bludgeon resistance', 'Сопротивление дубине'],
  pike: ['Pike resistance', 'Сопротивление копью'],
  shooting: ['Shooting resistance', 'Сопротивление стрельбе'],
  fire: ['Fire resistance', 'Сопротивление огню'],
  water: ['Water resistance', 'Сопротивление воде'],
  air: ['Air resistance', 'Сопротивление воздуху'],
  earth: ['Earth resistance', 'Сопротивление земле'],
  astral: ['Astral resistance', 'Сопротивление астралу'],
};

const statLabels = {
  body: ['Body', 'Сила'],
  agility: ['Agility', 'Ловкость'],
  mind: ['Mind', 'Разум'],
  spirit: ['Spirit', 'Дух'],
  health: ['Health', 'Жизнь'],
  mana: ['Mana', 'Мана'],
  damage: ['Damage', 'Урон'],
  attack: ['Attack', 'Атака'],
  absorption: ['Absorption', 'Броня'],
  defense: ['Defense', 'Защита'],
  vision: ['Sight', 'Обзор'],
  speed: ['Speed', 'Скорость'],
};

const hiddenLabels = {
  id: ['Identifier', 'Идентификатор'],
  typeId: ['Type ID', 'Идентификатор типа'],
  serverId: ['Server ID', 'Идентификатор шаблона'],
  rotationSpeed: ['Rotation speed', 'Скорость поворота'],
  attackChargeTime: ['Attack charge time', 'Время подготовки атаки'],
  attackRelaxTime: ['Attack recovery time', 'Время восстановления после атаки'],
  dyingTime: ['Dying time', 'Время умирания'],
};

const monsterHiddenLabels = {
  tokenSize: ['Footprint size', 'Размер в клетках'],
  withdraw: ['Withdraw threshold', 'Порог ближнего отступления'],
  wimpy: ['Wimpy threshold', 'Порог отступления при виде врага'],
  seeInvisible: ['See invisible range', 'Дальность обнаружения невидимых'],
};

const combatStats = [
  'body', 'agility', 'mind', 'spirit', 'health', 'mana', 'damage', 'attack', 'absorption', 'defense',
] as const;
const movementStats = ['vision', 'speed'] as const;

type HumanCharacteristics = z.infer<typeof humanSchema>;
type MonsterLevel = z.infer<typeof monsterLevelSchema>;
type UnitStats = HumanCharacteristics | MonsterLevel;
type HiddenCharacteristics = z.infer<typeof hiddenSchema>;
type CharacteristicsKind = InlineCharacteristics['kind'];
type Stat = keyof typeof statLabels;
type Cell = string | number | z.infer<typeof inlineRst> | undefined;
type Row = [label: string, ...values: Cell[]];

interface CharacteristicsTables {
  header: (string | number)[];
  main: Row[];
  hidden?: () => Row[];
}

export interface RstTable {
  header: string[];
  rows: (string | z.infer<typeof inlineRst>)[][];
}

type RenderRstTable = (table: RstTable) => Promise<string>;

async function renderTable(header: (string | number)[], rows: Row[], renderRstTable: RenderRstTable): Promise<string> {
  const cells = rows
    .filter(([, ...values]) => values.some((value) => value !== undefined))
    .map((row) => row.map((value) => typeof value === 'object' ? value : String(value ?? '—')));
  if (cells.some((row) => row.some((value) => typeof value === 'object'))) {
    return (await renderRstTable({ header: header.map(String), rows: cells })).trimEnd();
  }
  return [
    header,
    header.map(() => '---'),
    ...cells,
  ].map((row) => `| ${row.join(' | ')} |`).join('\n');
}

function statValue(profile: UnitStats, stat: Stat, language: number): Cell {
  if (stat === 'damage') {
    const { min, max, type } = profile.damage;
    const range = `${min}–${max}`;
    return type ? `${range} (${damageNames[type][language]})` : range;
  }
  if (stat === 'vision') return profile.vision.toFixed(1);
  if (stat === 'health' && 'level' in profile && language === 0) return profile.health.toLocaleString('en-US');
  if (stat === 'mana' && 'level' in profile && profile.class === 'fighter') return undefined;
  if (stat === 'attack' && 'level' in profile && profile.bypassesDefense) return undefined;
  return profile[stat];
}

function statRows(profiles: UnitStats[], stats: readonly Stat[], language: number): Row[] {
  return stats.map((stat) => [statLabels[stat][language], ...profiles.map((profile) => statValue(profile, stat, language))]);
}

function humanRows(profile: HumanCharacteristics, language: number): Row[] {
  const skillRows = profile.class === 'mage'
    ? schools.map<Row>((key) => [magicSkills[key][language], profile.skill[key]])
    : weaponTypes.map<Row>((key) => [weaponSkills[key][language], profile.skill[key]]);
  return [
    [classLabel[language], classNames[profile.class][language]],
    [['Sex', 'Пол'][language], sexNames[profile.sex][language]],
    ...statRows([profile], combatStats, language),
    ...skillRows,
    ...schools.map<Row>((key) => [resistanceLabels[key][language], profile.resistance[key]]),
    ...statRows([profile], movementStats, language),
    [['Notes', 'Примечания'][language], profile.notes],
  ];
}

function hiddenRows(profiles: HiddenCharacteristics[], language: number): Row[] {
  const keys = Object.keys(hiddenLabels) as Array<keyof HiddenCharacteristics>;
  return keys.map((key) => [hiddenLabels[key][language], ...profiles.map((profile) => profile[key])]);
}

function flagRow(label: string, values: Array<boolean | undefined>, language: number): Row {
  if (!values.some(Boolean)) return [label];
  const yes = ['Yes', 'Да'][language];
  const no = ['No', 'Нет'][language];
  return [label, ...values.map((value) => value ? yes : no)];
}

function regenerationRow(label: string, percentages: Array<number | undefined>): Row {
  return [label, ...percentages.map((value) => value === undefined ? undefined : `${value}%`)];
}

function monsterHiddenRows(levels: MonsterLevel[], language: number): Row[] {
  const keys = Object.keys(monsterHiddenLabels) as Array<keyof typeof monsterHiddenLabels>;
  const healthRates = levels.map((level) => level.healthRegeneration);
  const manaRates = levels.map((level) => level.class === 'mage' ? level.manaRegenerationPerTick : undefined);
  return [
    ...hiddenRows(levels.map((level) => hiddenSchema.parse(level)), language),
    regenerationRow(['Health regeneration', 'Восстановление жизни'][language], healthRates),
    regenerationRow(['Mana regeneration', 'Восстановление маны'][language], manaRates),
    ...keys.map<Row>((key) => [monsterHiddenLabels[key][language], ...levels.map((level) => level[key])]),
    [['Base kill reward', 'Базовая награда за убийство'][language], ...levels.map((level) => level.reward)],
    flagRow(['Flying', 'Полёт'][language], levels.map((level) => level.isFlying), language),
    flagRow(['Hovering', 'Парение'][language], levels.map((level) => level.isHovering), language),
    ...schools.map<Row>((key) => [magicSkills[key][language], ...levels.map((level) => level.skill?.[key])]),
  ];
}

function characteristicsTables(kind: CharacteristicsKind, data: unknown, language: number): CharacteristicsTables {
  const header = [['Characteristic', 'Характеристика'][language], ['Value', 'Значение'][language]];
  if (kind === 'human') {
    const profile = humanSchema.parse(data);
    return {
      header,
      main: humanRows(profile, language),
      hidden: () => hiddenRows([humanHiddenSchema.parse(profile)], language),
    };
  }
  if (kind === 'monster') {
    const { levels } = monsterSchema.parse(data);
    return {
      header: [['Level', 'Уровень'][language], ...levels.map(({ level }) => level)],
      main: [
        [classLabel[language], ...levels.map((level) => classNames[level.class][language])],
        ...statRows(levels, combatStats, language),
        flagRow(['Bypasses Defense and Absorption', 'Игнорирует защиту и броню'][language],
          levels.map((level) => level.bypassesDefense), language),
        ...damageTypes.map<Row>((key) => [resistanceLabels[key][language], ...levels.map((level) => level.resistance[key])]),
        ...statRows(levels, movementStats, language),
        [['Notes', 'Примечания'][language], ...levels.map((level) => level.notes)],
      ],
      hidden: () => monsterHiddenRows(levels, language),
    };
  }

  const profile = kind === 'material' ? materialSchema.parse(data) : qualitySchema.parse(data);
  const keys = Object.keys(modifierLabels) as Array<keyof typeof modifierLabels>;
  const capacity: Row = 'baseMagicPower' in profile
    ? [['Base enchantment capacity', 'Базовая магическая сила'][language], profile.baseMagicPower]
    : [['Enchantment capacity', 'Магическая сила'][language], `×${profile.magicPowerMultiplier}`];
  return {
    header,
    main: [
      [hiddenLabels.id[language], profile.id],
      ...keys.map<Row>((key) => [modifierLabels[key][language], `×${profile[key]}`]),
      capacity,
    ],
  };
}

export const characteristicsFilePattern = /^characteristics(?:\.(?:en|ru))?\.yaml$/;
const characteristicsBlock = /<div class="(human|monster|material|quality)-characteristics"(?: type="([^"]*)")?>\s*([^<>]*?)\s*<\/div>/g;

async function readSidecar(filePath: string, locale: SiteLocale): Promise<{ source: string; path: string }> {
  const filenames = [`characteristics.${locale}.yaml`, 'characteristics.yaml'];
  for (const filename of filenames) {
    const path = join(dirname(filePath), filename);
    const source = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (source !== undefined) return { source, path };
  }
  throw new Error(`Missing characteristics for ${filePath} (expected ${filenames.join(' or ')}).`);
}

export async function renderCharacteristics(
  body: string,
  filePath: string,
  locale: SiteLocale,
  renderRstTable: RenderRstTable,
  inlineSources: ReadonlyMap<string, InlineCharacteristics>,
): Promise<string> {
  const blocks = [...body.matchAll(characteristicsBlock)];
  const references = new Set(blocks.map(([, , , reference]) => reference));
  for (const [reference, { line }] of inlineSources) {
    if (!references.has(reference)) {
      throw new Error(`Pandoc did not recognize the inline characteristics directive in ${filePath}:${line}.`);
    }
  }
  if (!blocks.length) return body;

  const kind = blocks[0][1] as CharacteristicsKind;
  const language = locale === 'ru' ? 1 : 0;
  const modifier = kind === 'material' || kind === 'quality';
  const sources = new Map<string, { tables: CharacteristicsTables; path: string }>();
  const rendered = new Map<string, string>();
  for (const [markup, blockKind, type, reference] of blocks) {
    if (rendered.has(markup)) continue;
    if (kind !== blockKind) {
      throw new Error(`The characteristics directives in ${filePath} must use the same kind.`);
    }
    if (type !== undefined && (type !== 'hidden' || modifier)) {
      throw new Error(`Unknown ${kind}-characteristics type ${type} in ${filePath}.`);
    }
    const inline = inlineSources.get(reference);
    if (inline && (modifier || inline.kind !== kind)) {
      throw new Error(`The ${kind}-characteristics directive in ${filePath} cannot use this inline YAML.`);
    }
    const sourceKey = inline ? reference : reference.replace(/^\.\//, '');
    if (!inline && sourceKey !== 'characteristics.yaml') {
      const alternative = modifier ? '' : ' or contain inline YAML';
      throw new Error(`The ${kind}-characteristics directive in ${filePath} must reference ./characteristics.yaml${alternative}.`);
    }

    let entry = sources.get(sourceKey);
    if (!entry) {
      const { source, path } = inline
        ? { source: inline.yaml, path: `${filePath}:${inline.line}` }
        : await readSidecar(filePath, locale);
      try {
        entry = { tables: characteristicsTables(kind, parseYaml(source), language), path };
      } catch (error) {
        throw new Error(`Invalid ${kind} characteristics in ${path}`, { cause: error });
      }
      sources.set(sourceKey, entry);
    }
    try {
      const { header, main, hidden } = entry.tables;
      rendered.set(markup, await renderTable(header, type === 'hidden' ? hidden!() : main, renderRstTable));
    } catch (error) {
      throw new Error(`Invalid ${kind} characteristics in ${entry.path}`, { cause: error });
    }
  }
  return body.replace(characteristicsBlock, (markup) => rendered.get(markup)!);
}
