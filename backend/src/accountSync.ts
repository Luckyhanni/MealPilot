import { isPostgresEnabled, updatePostgresStore } from "./postgresStore.js";
import { readStore, writeStore } from "./store.js";

type RecipeRef = { title: string; image: string; section?: string; portions?: string };
type View = "recipe" | "shopping" | null;
type State = {
  favorites: Record<string, RecipeRef & { selected: boolean }>;
  devices: Record<string, number>;
  recipe?: RecipeRef | null;
  shopping?: RecipeRef;
  active?: View;
};
type Change = { seq: number } & (
  | { type: "import"; favorites: RecipeRef[]; recipe?: RecipeRef; shopping?: RecipeRef; active?: View }
  | { type: "favorite"; recipe: RecipeRef; selected: boolean }
  | { type: "view"; active: "recipe" | "shopping"; recipe: RecipeRef }
  | { type: "close" }
);

const pendingWrites = new Map<string, Promise<State>>();
const empty = (): State => ({ favorites: {}, devices: {} });
const keyFor = (userId: string) => `account-sync.${userId}.json`;
const recipeKey = ({ title, image }: RecipeRef) => JSON.stringify([title, image]);

function recipe(value: unknown): RecipeRef | undefined {
  if (!value || typeof value !== "object") return;
  const { title, image, section, portions } = value as Partial<RecipeRef>;
  if (typeof title !== "string" || !title.trim() || title.length > 300 ||
      typeof image !== "string" || image.length > 2048) return;
  return {
    title: title.trim(), image,
    ...(typeof section === "string" && ["Übersicht", "Zutaten", "Anleitung"].includes(section) ? { section } : {}),
    ...(typeof portions === "string" && /^[1-4]$/.test(portions) ? { portions } : {}),
  };
}

export function parseAccountChanges(body: unknown): { device: string; changes: Change[] } | null {
  if (!body || typeof body !== "object") return null;
  const { device, changes } = body as { device?: unknown; changes?: unknown };
  if (typeof device !== "string" || !/^[a-f0-9-]{36}$/i.test(device) ||
      !Array.isArray(changes) || changes.length === 0 || changes.length > 100) return null;
  const parsed: Change[] = [];
  let last = 0;
  for (const change of changes) {
    if (!change || !Number.isSafeInteger(change.seq) || change.seq <= last) return null;
    last = change.seq;
    const ref = recipe(change.recipe);
    if (change.type === "favorite" && ref && typeof change.selected === "boolean") {
      parsed.push({ seq: last, type: "favorite", recipe: ref, selected: change.selected });
    } else if (change.type === "view" && ref && (change.active === "recipe" || change.active === "shopping")) {
      parsed.push({ seq: last, type: "view", active: change.active, recipe: ref });
    } else if (change.type === "close") {
      parsed.push({ seq: last, type: "close" });
    } else if (change.type === "import" && Array.isArray(change.favorites) && change.favorites.length <= 500) {
      const favorites: RecipeRef[] = [];
      for (const value of change.favorites) {
        const valid = recipe(value);
        if (!valid) return null;
        favorites.push(valid);
      }
      const shopping = recipe(change.shopping);
      const active = change.active === "recipe" && ref ? "recipe" :
        change.active === "shopping" && shopping ? "shopping" : undefined;
      parsed.push({ seq: last, type: "import", favorites, recipe: ref, shopping, active });
    } else return null;
  }
  return { device: device.toLowerCase(), changes: parsed };
}

function publicState(state: State) {
  return {
    recipe: state.recipe ?? null,
    shopping: state.shopping ?? null,
    active: state.active ?? null,
    favorites: Object.values(state.favorites).filter(item => item.selected).map(({ title, image }) => ({ title, image })),
  };
}

export async function readAccountSync(userId: string) {
  return publicState(await readStore(keyFor(userId), empty()));
}

export async function updateAccountSync(userId: string, device: string, changes: Change[]) {
  const key = keyFor(userId);
  const update = (state: State) => {
    let acknowledged = state.devices[device] ?? 0;
    for (const change of changes) {
      if (change.seq <= acknowledged) continue;
      if (change.type === "favorite") {
        state.favorites[recipeKey(change.recipe)] = { ...change.recipe, selected: change.selected };
      } else if (change.type === "view") {
        state[change.active] = change.recipe;
        state.active = change.active;
      } else if (change.type === "close") {
        state.recipe = null;
        state.active = null;
      } else {
        for (const ref of change.favorites) {
          state.favorites[recipeKey(ref)] ??= { ...ref, selected: true };
        }
        if (state.recipe === undefined && change.recipe) state.recipe = change.recipe;
        if (state.shopping === undefined && change.shopping) state.shopping = change.shopping;
        if (state.active === undefined && change.active) state.active = change.active;
      }
      acknowledged = change.seq;
    }
    state.devices[device] = acknowledged;
    return state;
  };

  if (isPostgresEnabled()) return publicState(await updatePostgresStore(key, empty(), update));

  // Serialize writes in the local/legacy server process as well.
  const previous = pendingWrites.get(key);
  const next = (async () => {
    await previous?.catch(() => undefined);
    const result = update(await readStore(key, empty()));
    await writeStore(key, result);
    return result;
  })();
  pendingWrites.set(key, next);
  try {
    return publicState(await next);
  } finally {
    if (pendingWrites.get(key) === next) pendingWrites.delete(key);
  }
}
