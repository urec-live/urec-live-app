export interface AssistantEntity {
  id: number;
  kind: "exercise" | "machine";
  name: string;
  aliases?: string[];
}

export interface EntityMention {
  start: number;
  end: number;
  entity: AssistantEntity;
}

/** Only link unique, catalog-backed names; prefer the longest complete name. */
export function createEntityMatcher(entities: AssistantEntity[]) {
  const names = new Map<string, AssistantEntity | null>();
  for (const entity of entities) {
    for (const label of [entity.name, ...(entity.aliases ?? [])]) {
      const name = label.trim().toLowerCase();
      if (name.length < 3) continue;
      const previous = names.get(name);
      names.set(name, previous === undefined || (previous?.id === entity.id && previous.kind === entity.kind)
        ? entity : null);
    }
  }
  const labels = [...names.keys()].filter(name => names.get(name)).sort((a, b) => b.length - a.length);
  const pattern = labels.length ? new RegExp(
    `(?:${labels.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "giu",
  ) : null;
  return (text: string): EntityMention[] => {
    if (!pattern) return [];
    return [...text.matchAll(pattern)].filter(match =>
      !/[\p{L}\p{N}_]/u.test(text[match.index! - 1] ?? "") &&
      !/[\p{L}\p{N}_]/u.test(text[match.index! + match[0].length] ?? ""),
    ).map(match => ({
      start: match.index!, end: match.index! + match[0].length,
      entity: names.get(match[0].toLowerCase())!,
    }));
  };
}
