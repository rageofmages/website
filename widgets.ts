import { z } from 'astro/zod';
import { parse as parseYaml } from 'yaml';
import { gameDirectories, type SiteLocale } from './site.mjs';

const weaponTypes = ['blade', 'axe', 'bludgeon', 'pike', 'shooting'] as const;
const schools = ['fire', 'water', 'air', 'earth', 'astral'] as const;
const damageTypes = [...weaponTypes, ...schools] as const;
const integer = z.number().int();
const schoolValues = z.record(z.enum(schools), integer);
const inlineRst = z.string().trim().min(1);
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
type Stat = keyof typeof statLabels;
type Cell = string | number | undefined;
type Row = [label: string, ...values: Cell[]];

interface WidgetTable {
  header: (string | number)[];
  main: Row[];
  hidden?: () => Row[];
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

function characteristicsHeader(language: number): string[] {
  return language === 0 ? ['Characteristic', 'Value'] : ['Характеристика', 'Значение'];
}

function humanCharacteristics(data: unknown, language: number): WidgetTable {
  const profile = humanSchema.parse(data);
  return {
    header: characteristicsHeader(language),
    main: humanRows(profile, language),
    hidden: () => hiddenRows([humanHiddenSchema.parse(profile)], language),
  };
}

function monsterCharacteristics(data: unknown, language: number): WidgetTable {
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

function modifierCharacteristics(
  profile: z.infer<typeof materialSchema> | z.infer<typeof qualitySchema>,
  language: number,
): WidgetTable {
  const keys = Object.keys(modifierLabels) as Array<keyof typeof modifierLabels>;
  const capacity: Row = 'baseMagicPower' in profile
    ? [['Base enchantment capacity', 'Базовая магическая сила'][language], profile.baseMagicPower]
    : [['Enchantment capacity', 'Магическая сила'][language], `×${profile.magicPowerMultiplier}`];
  return {
    header: characteristicsHeader(language),
    main: [
      [hiddenLabels.id[language], profile.id],
      ...keys.map<Row>((key) => [modifierLabels[key][language], `×${profile[key]}`]),
      capacity,
    ],
  };
}

type Labels = readonly [english: string, russian: string];
type Widget = (data: unknown, language: number) => WidgetTable;

const identifier = z.number().int().nonnegative();
const cell = z.union([z.number(), inlineRst]);
const id = ['Identifier', 'Идентификатор'] as const;
const equipmentSlot = ['Equipment slot', 'Ячейка экипировки'] as const;
const requiredClass = ['Required class', 'Требуемый класс'] as const;
const handling = ['Handling', 'Хват'] as const;
const baseValue = ['Base value', 'Базовая стоимость'] as const;
const range = ['Range', 'Дистанция'] as const;
const spell = ['Spell', 'Заклинание'] as const;
const spellPower = ['Spell power', 'Мощность заклинания'] as const;

function characteristics(labels: Record<string, Labels>, required: string[] = []): Widget {
  const fields = Object.entries(labels);
  const schema = z.strictObject(Object.fromEntries(fields.map(([key]) => [
    key, key === 'id' ? identifier : required.includes(key) ? cell : cell.optional(),
  ])));
  return (data, language) => {
    const values = schema.parse(data);
    const rows: Row[] = [];
    for (const [key, label] of fields) {
      const value = values[key];
      if (value !== undefined) rows.push([label[language], value]);
    }
    return { header: characteristicsHeader(language), main: rows };
  };
}

const lootSchema = z.strictObject({
  levels: z.array(z.strictObject({
    level: z.number().int().positive(),
    item: cell.optional(),
    gold: cell,
  })).nonempty().refine(
    (levels) => new Set(levels.map(({ level }) => level)).size === levels.length,
    { message: 'Loot levels must be unique.' },
  ),
});

function monsterLoot(data: unknown, language: number): WidgetTable {
  const levels = lootSchema.parse(data).levels.sort((a, b) => a.level - b.level);
  const header = [['Level', 'Уровень'][language], ...levels.map(({ level }) => level)];
  const rows: Row[] = [];
  if (levels.some(({ item }) => item !== undefined)) {
    rows.push([['Item in sack', 'Предмет в мешке'][language], ...levels.map(({ item }) => item ?? '—')]);
  }
  rows.push([['Gold collected from sack', 'Золото при подборе мешка'][language], ...levels.map(({ gold }) => gold)]);
  return { header, main: rows };
}

const widgets = {
  human: humanCharacteristics,
  monster: monsterCharacteristics,
  material: (data, language) => modifierCharacteristics(materialSchema.parse(data), language),
  quality: (data, language) => modifierCharacteristics(qualitySchema.parse(data), language),
  item: characteristics({
    id,
    quality: ['Quality', 'Качество'],
    material: ['Material', 'Материал'],
    shape: ['Shape', 'Форма'],
    equipmentSlot,
    requiredClass,
    handling,
    baseValue,
    weight: ['Weight', 'Вес'],
    attackType: ['Attack type', 'Тип атаки'],
    physicalDamage: ['Physical damage', 'Физический урон'],
    attackBonus: ['Attack bonus', 'Бонус к атаке'],
    defense: ['Defense', 'Защита'],
    absorption: ['Absorption', 'Броня'],
    enchantmentCapacity: ['Enchantment capacity', 'Магическая сила'],
    range,
    magicSchool: ['Magic school', 'Школа магии'],
    effect: ['Effect', 'Эффект'],
    duration: ['Duration (game ticks)', 'Длительность (такты игры)'],
    spell,
    spellPower,
  }),
  'magic-item': characteristics({
    spell,
    spellPower,
    damage: ['Damage', 'Урон'],
    damagePerPulse: ['Damage per pulse', 'Урон за срабатывание'],
    fireResistanceBonus: ['Fire resistance bonus', 'Прибавка к сопротивлению магии огня'],
    lifeRestored: ['Life restored', 'Восстановление жизни'],
    spirit: ['Spirit', 'Дух'],
    range,
    duration: ['Duration', 'Длительность'],
    id,
  }),
  shape: characteristics({
    id: ['Shape identifier', 'Идентификатор формы'],
    category: ['Category', 'Категория'],
    requiredClass,
    equipmentSlot,
    handling,
    baseValue,
    baseWeight: ['Base weight', 'Базовый вес'],
    basePhysicalDamage: ['Base physical damage', 'Базовый физический урон'],
    baseAttackBonus: ['Base attack bonus', 'Базовый бонус к атаке'],
    baseDefense: ['Base defense', 'Базовая защита'],
    baseAbsorption: ['Base absorption', 'Базовая броня'],
    range,
    materials: ['Materials', 'Материалы'],
  }, ['category']),
  'equipment-slot': characteristics({
    id: ['Slot identifier', 'Идентификатор ячейки'],
    availableTo: ['Available to', 'Доступно'],
  }, ['availableTo']),
  'monster-loot': monsterLoot,
  spell: characteristics({
    id,
    magicSchool: ['Magic school', 'Сфера магии'],
    target: ['Target', 'Цель'],
    blastArea: ['Blast area', 'Область взрыва'],
    manaCost: ['Mana cost', 'Расход маны'],
    baseRange: ['Base range', 'Базовая дистанция'],
    baseDamage: ['Base damage', 'Базовый урон'],
    baseDamagePerPulse: ['Base damage per pulse', 'Базовый урон за срабатывание'],
    baseDuration: ['Base duration', 'Базовая длительность'],
    baseHealing: ['Base healing', 'Базовое восстановление жизни'],
  }, ['magicSchool', 'target']),
} satisfies Record<string, Widget>;

export type WidgetName = keyof typeof widgets;
export const widgetNames = Object.keys(widgets);

export function renderWidget(name: WidgetName, yaml: string, type: string | undefined, locale: SiteLocale): string {
  const { header, main, hidden } = widgets[name](parseYaml(yaml), locale === 'en' ? 0 : 1);
  const visible = type === undefined ? main : type === 'hidden' ? hidden?.() : undefined;
  if (!visible) throw new Error(`Unknown ${name} type ${type}.`);
  const rows = [header, ...visible.filter(([, ...values]) => values.some((value) => value !== undefined))];
  const lines = ['.. list-table::', '   :header-rows: 1', ''];
  for (const row of rows) {
    for (const [index, value] of row.entries()) {
      const source = String(value ?? '—').replace(/\r\n?/g, '\n');
      if (/(?:^|\n)[ \t]*\.\.(?:[ \t]|$)|\n[ \t]*\n/.test(source)) {
        throw new Error('Expected inline RST in a table cell, without directives or blank lines.');
      }
      lines.push((index === 0 ? '   * - ' : '     - ') + source.replace(/[ \t]*\n[ \t]*/g, ' '));
    }
  }
  return lines.join('\n') + '\n';
}
