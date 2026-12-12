type SpiceMix = {
  name: string;
  parts: ReadonlyArray<readonly [ingredient: string, parts: number]>;
};

// Household alternatives. Parts are by weight and preserve the recipe's total
// seasoning amount. They are recipe estimates, not the suppliers' formulas.
const mixes = {
  // Published labels: https://www.hellofresh.de/recipes/market/paprika-mix-6896047d464ec79ed4709d87
  paprika: {
    name: "Paprikamischung",
    parts: [["Paprikapulver edelsüß", 11], ["Zwiebelpulver", 3], ["Tomatenpulver", 2], ["Knoblauchpulver", 1], ["Schwarzer Pfeffer, gemahlen", 1], ["Salz", 2]],
  },
  // https://www.hellofresh.de/recipes/market/muscat-mix-689604ad9643892dc8fbfc54
  muskat: {
    name: "Muskat-Gemüsewürze",
    parts: [["Gemüsebrühpulver", 12], ["Zwiebelpulver", 3], ["Petersilie, getrocknet", 2], ["Knoblauchpulver", 2], ["Muskatnuss, gemahlen", 1]],
  },
  // https://www.hellofresh.de/recipes/market/fiesta-689604399643892dc8fbfc44
  fiesta: {
    name: "Paprika-Kreuzkümmel-Mischung",
    parts: [["Paprikapulver edelsüß", 8], ["Kreuzkümmel, gemahlen", 4], ["Tomatenpulver", 2], ["Knoblauchpulver", 2], ["Piment, gemahlen", 1], ["Zimt, gemahlen", 1], ["Chiliflocken", 1], ["Salz", 1]],
  },
  // https://www.hellofresh.de/recipes/market/piri-piri-mix-68960552cc90c7911daf9487
  "piri piri": {
    name: "Piri-Piri-Mischung",
    parts: [["Paprikapulver edelsüß", 7], ["Paprikapulver geräuchert", 2], ["Chiliflocken", 2], ["Ingwer, gemahlen", 1], ["Schwarzer Pfeffer, gemahlen", 1], ["Koriandersaat, gemahlen", 1], ["Knoblauchpulver", 1], ["Orangenschale, getrocknet", 1], ["Majoran, getrocknet", 1], ["Zucker", 2], ["Salz", 1]],
  },
  // https://www.hellofresh.de/recipes/market/buon-apetito-689603e9464ec79ed4709d6f
  "buon appetito": {
    name: "Tomaten-Kräuter-Mischung",
    parts: [["Tomatenpulver", 8], ["Rosmarin, getrocknet", 3], ["Oregano, getrocknet", 3], ["Basilikum, getrocknet", 2], ["Thymian, getrocknet", 1], ["Zwiebelpulver", 1], ["Knoblauchpulver", 1], ["Chiliflocken", 1]],
  },
  // https://www.hellofresh.de/recipes/market/griechische-grillplatte-664d9e347d59947cc3a74649
  souflaki: {
    name: "Griechische Oregano-Mischung",
    parts: [["Knoblauchpulver", 6], ["Oregano, getrocknet", 5], ["Tomatenpulver", 4], ["Paprikapulver edelsüß", 4], ["Cayennepfeffer", 1]],
  },
  // https://www.hellofresh.nl/recipes/market/spice-bundle-6894665dcc90c7911daf2be0
  harissa: {
    name: "Harissa-Trockenmischung",
    parts: [["Paprikapulver edelsüß", 8], ["Chiliflocken", 3], ["Kreuzkümmel, gemahlen", 3], ["Koriandersaat, gemahlen", 2], ["Knoblauchpulver", 2], ["Piment, gemahlen", 1], ["Salz", 1]],
  },
  // Remaining profiles were cross-checked against the package transcriptions at
  // https://github.com/Schischu/hello_fresh_gewuerze and adapted for the pantry.
  aloha: {
    name: "Mango-Zitronen-Würze",
    parts: [["Getrocknete Mango, fein gehackt", 6], ["Zucker", 3], ["Kurkuma, gemahlen", 3], ["Zitronenschale, getrocknet", 2], ["Kreuzkümmel, gemahlen", 2], ["Rosmarin, getrocknet", 1], ["Basilikum, getrocknet", 1], ["Chiliflocken", 1], ["Salz", 1]],
  },
  cajun: {
    name: "Cajun-Mischung",
    parts: [["Paprikapulver edelsüß", 8], ["Zwiebelpulver", 3], ["Knoblauchpulver", 2], ["Koriandersaat, gemahlen", 1], ["Fenchelsaat, gemahlen", 1], ["Thymian, getrocknet", 1], ["Oregano, getrocknet", 1], ["Schwarzer Pfeffer, gemahlen", 1], ["Cayennepfeffer", 1], ["Salz", 1]],
  },
  curry: {
    name: "Milde Curry-Mischung",
    parts: [["Koriandersaat, gemahlen", 6], ["Kurkuma, gemahlen", 5], ["Kreuzkümmel, gemahlen", 4], ["Bockshornklee, gemahlen", 2], ["Paprikapulver edelsüß", 2], ["Muskatnuss, gemahlen", 1]],
  },
  dukkah: {
    name: "Sesam-Dukkah",
    parts: [["Sesamsamen, geröstet", 10], ["Koriandersaat, gemahlen", 3], ["Kreuzkümmel, gemahlen", 2], ["Senfpulver", 2], ["Kardamom, gemahlen", 1], ["Schwarzer Pfeffer, gemahlen", 1], ["Salz", 1]],
  },
  grünzeug: {
    name: "Zitronen-Kräuter-Würze",
    parts: [["Zwiebelpulver", 5], ["Thymian, getrocknet", 4], ["Basilikum, getrocknet", 4], ["Schnittlauch, getrocknet", 3], ["Zitronenschale, getrocknet", 2], ["Chiliflocken", 1], ["Salz", 1]],
  },
  "kokos curry": {
    name: "Kokos-Curry-Mischung",
    parts: [["Kokosraspeln", 8], ["Kreuzkümmel, gemahlen", 3], ["Zucker", 2], ["Bockshornklee, gemahlen", 2], ["Kardamom, gemahlen", 2], ["Chiliflocken", 1], ["Nelken, gemahlen", 1], ["Salz", 1]],
  },
  mezze: {
    name: "Tomaten-Kreuzkümmel-Mischung",
    parts: [["Tomatenpulver", 9], ["Knoblauchpulver", 5], ["Kreuzkümmel, gemahlen", 5], ["Chiliflocken", 1]],
  },
  patatas: {
    name: "Kartoffelwürze",
    parts: [["Paprikapulver edelsüß", 8], ["Zwiebelpulver", 4], ["Kreuzkümmel, gemahlen", 3], ["Kurkuma, gemahlen", 2], ["Muskatnuss, gemahlen", 1], ["Salz", 2]],
  },
  "smoky paprika": {
    name: "Rauchpaprikamischung",
    parts: [["Paprikapulver geräuchert", 9], ["Paprikapulver edelsüß", 4], ["Schwarzer Pfeffer, gemahlen", 2], ["Senfpulver", 2], ["Chiliflocken", 1], ["Zucker", 1], ["Salz", 1]],
  },
  umami: {
    name: "Pilz-Tomaten-Würze",
    parts: [["Getrocknete Steinpilze, gemahlen", 6], ["Tomatenpulver", 4], ["Zwiebelpulver", 2], ["Knoblauchpulver", 2], ["Sumach", 2], ["Paprikapulver geräuchert", 2], ["Salz", 2]],
  },
} satisfies Record<string, SpiceMix>;

const mixNames = [...Object.keys(mixes), "smokey paprika", "muscat", "souvlaki", "gruenzeug"];
const aliases = mixNames.map((name) => name.replace(/ /g, "\\s+")).join("|");
const mixReference = new RegExp(
  `(?:(vom)\\s+)?(?:Gewürzmischung(?:en)?\\s+)?[„“”"'«]?(?:Hello\\s+(${aliases})|(?:Hello\\s+)?Paprikagewürz)(?:\\s*[“”"'»])?(?:\\s+Gewürzmischung)?(?=$|[\\s,.;:!?)\\]])`,
  "giu",
);
const mixLine = new RegExp(
  `^(\\d+(?:[,.]\\d+)?)\\s*g\\s+(?:Gewürzmischung\\s+)?[„“”"'«]?Hello\\s+(${aliases})(?:\\s*[“”"'»])?(?:\\s+Gewürzmischung)?(?:\\s+\\([^)]*\\))*$`,
  "iu",
);
const knownMixNames = new Set(Object.values(mixes).map(({ name }) => name));
const preparationTitle = "Gewürze mischen";
const spiceIngredients = new Set(
  Object.values(mixes).flatMap(({ parts }) => parts.map(([ingredient]) => ingredient.toLowerCase())),
);
// The existing pantry and price rules already handle these staples.
spiceIngredients.delete("salz");
spiceIngredients.delete("zucker");
spiceIngredients.delete("gemüsebrühpulver");

export function isSpiceMixIngredient(name: string) {
  return spiceIngredients.has(name.toLowerCase());
}

function getMix(name: string): SpiceMix {
  const key = name.toLowerCase().replace(/\s+/g, " ")
    .replace("smokey", "smoky")
    .replace("muscat", "muskat")
    .replace("souvlaki", "souflaki")
    .replace("gruenzeug", "grünzeug") as keyof typeof mixes;
  return mixes[key];
}

function spiceLines(grams: number, mix: SpiceMix) {
  const total = mix.parts.reduce((sum, [, part]) => sum + part, 0);
  let partsUsed = 0;
  let tenthsUsed = 0;
  return mix.parts.flatMap(([ingredient, part]) => {
    partsUsed += part;
    const tenths = Math.round(grams * 10 * partsUsed / total);
    const amount = (tenths - tenthsUsed) / 10;
    tenthsUsed = tenths;
    return amount > 0 ? [`${String(amount).replace(".", ",")} g ${ingredient} (für die ${mix.name})`] : [];
  });
}

type SpiceRecipe = {
  ingredients: string[];
  instructions?: { title?: string; text: string; imageUrl?: string }[];
};

export function normalizeRecipeSpices<T extends SpiceRecipe>(recipe: T): T {
  if (!recipe.ingredients?.length) return recipe;
  const usedMixes = new Set<string>();
  let changed = false;
  const ingredients = recipe.ingredients.flatMap((line) => {
    const match = line.trim().match(mixLine);
    if (!match) {
      const preparedMix = line.match(/\(für die ([^)]+)\)$/)?.[1];
      if (preparedMix && knownMixNames.has(preparedMix)) usedMixes.add(preparedMix);
      return [line];
    }
    const mix = getMix(match[2]);
    changed = true;
    usedMixes.add(mix.name);
    return spiceLines(Number(match[1].replace(",", ".")), mix);
  });
  if (usedMixes.size === 0) return recipe;

  const rewrite = (text: string) => text.replace(mixReference, (whole, from?: string, alias?: string) => {
    const replacement = alias ? getMix(alias).name : mixes.paprika.name;
    return usedMixes.has(replacement) ? `${from ? "von der " : ""}${replacement}` : whole;
  });
  const instructions = recipe.instructions?.map((step) => {
    const text = rewrite(step.text);
    const title = step.title && rewrite(step.title);
    if (text === step.text && title === step.title) return step;
    changed = true;
    return { ...step, text, ...(title ? { title } : {}) };
  });
  if (instructions?.length) {
    const mixNames = [...usedMixes].join(", ");
    const text = usedMixes.size === 1
      ? `Für die ${mixNames} die in der Zutatenliste markierten Zutaten vermischen.`
      : `Die in der Zutatenliste markierten Zutaten je Mischung separat vermengen. Die Mischungen bereithalten (${mixNames}).`;
    const prepIndex = instructions.findIndex((step) => step.title === preparationTitle);
    if (prepIndex < 0) {
      instructions.unshift({ title: preparationTitle, text });
      changed = true;
    } else if (instructions[prepIndex].text !== text) {
      instructions[prepIndex] = { title: preparationTitle, text };
      changed = true;
    }
  }
  return changed ? { ...recipe, ingredients, ...(instructions ? { instructions } : {}) } : recipe;
}
