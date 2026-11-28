import { convertAim, MDM_PRESETS, SCREEN_FORMATS } from "../converter/aims";
import { cmPer360, convertToAll, parseDpi, parseSens, type ParseResult } from "../converter/converter";
import type { Aim, Game } from "../converter/schema";
import { el } from "./dom";
import { formatCm, formatPercent, formatSens } from "./format";

const ALL_GAMES = "__all__";
const HIPFIRE = "__hipfire__";

interface Field {
  wrapper: HTMLDivElement;
  input: HTMLInputElement;
  error: HTMLParagraphElement;
}

function numberField(id: string, label: string, value: string, placeholder = ""): Field {
  const input = el("input", {
    id,
    type: "text",
    inputMode: "decimal",
    autocomplete: "off",
    spellcheck: false,
    value,
    placeholder,
  });
  const error = el("p", { className: "field-error" });
  const wrapper = el("div", { className: "field" }, [el("label", { htmlFor: id, textContent: label }), input, error]);
  return { wrapper, input, error };
}

function gameSelect(id: string, games: readonly Game[], selectedId: string, withAll = false): HTMLSelectElement {
  const options = games.map((g) => el("option", { value: g.id, textContent: g.name, selected: g.id === selectedId }));
  if (withAll) options.push(el("option", { value: ALL_GAMES, textContent: "Tous les jeux" }));
  return el("select", { id }, options);
}

function labeled(id: string, label: string, control: HTMLElement): HTMLDivElement {
  return el("div", { className: "field" }, [el("label", { htmlFor: id, textContent: label }), control]);
}

function unverifiedBadge(item: { verified: boolean; source: string }): HTMLElement | null {
  if (item.verified) return null;
  return el("span", { className: "badge badge-unverified", textContent: "non vérifié", title: `Source : ${item.source}` });
}

/** Shows the error under the field and returns the parsed value, or null if invalid. */
function check(field: Field, result: ParseResult<number>): number | null {
  field.error.textContent = result.ok ? "" : result.error;
  field.input.setAttribute("aria-invalid", String(!result.ok));
  return result.ok ? result.value : null;
}

function clearError(field: Field): void {
  field.error.textContent = "";
  field.input.setAttribute("aria-invalid", "false");
}

function aimResult(target: Game, aim: Aim, mdm: number, screenAspect: number): HTMLElement[] {
  if (!target.hipFov) return [];
  const value = convertAim(target.hipFov, aim, mdm, screenAspect);
  const badge = unverifiedBadge(aim);
  const shared = target.aims.filter((a) => a.id !== aim.id && a.setting === aim.setting);
  const nodes: HTMLElement[] = [
    el("p", { className: "result-label", textContent: `${aim.name} — MDM ${formatPercent(mdm)}` }),
    el("p", { className: "result-aim" }, [
      el("code", { textContent: aim.setting }),
      el("span", { textContent: ` ${formatSens(value)}` }),
      ...(badge ? [badge] : []),
    ]),
  ];
  if (shared.length > 0) {
    nodes.push(
      el("p", {
        className: "result-note",
        textContent: `Ce réglage est commun à ${shared.map((a) => a.name).join(", ")} : choisis la lunette que tu utilises le plus.`,
      }),
    );
  }
  return nodes;
}

export function converterView(games: readonly Game[]): HTMLElement {
  const byId = new Map(games.map((g) => [g.id, g]));
  const sourceSelect = gameSelect("source-game", games, "cs2");
  const targetSelect = gameSelect("target-game", games, games.find((g) => g.id !== "cs2")?.id ?? "", true);
  const sens = numberField("sens", "Sensibilité", "1");
  const dpi = numberField("dpi", "DPI", "800");
  const dpiTarget = numberField("dpi-target", "DPI cible (optionnel)", "", "identique");
  const aimSelect = el("select", { id: "aim" });
  const mdmSelect = el(
    "select",
    { id: "mdm" },
    MDM_PRESETS.map((c, i) => el("option", { value: String(i), textContent: formatPercent(c) })),
  );
  const screenSelect = el(
    "select",
    { id: "screen" },
    SCREEN_FORMATS.map((f, i) => el("option", { value: String(i), textContent: f.label })),
  );
  const aimNote = el("p", { className: "field-note" });
  const sourceBadge = el("span");
  const result = el("section", { className: "result" });
  result.setAttribute("aria-live", "polite");

  function currentTarget(): Game | undefined {
    return targetSelect.value === ALL_GAMES ? undefined : byId.get(targetSelect.value);
  }

  /** Rebuilds the aim list for the selected target game, keeping the current choice if possible. */
  function refreshAims(): void {
    const target = currentTarget();
    const aims = target?.aims ?? [];
    const previous = aimSelect.value;
    aimSelect.replaceChildren(
      el("option", { value: HIPFIRE, textContent: "Hipfire (sans visée)" }),
      ...aims.map((a) => el("option", { value: a.id, textContent: a.name, selected: a.id === previous })),
    );
    aimSelect.disabled = aims.length === 0;
    if (!target) aimNote.textContent = "Choisis un seul jeu cible pour convertir une visée.";
    else if (aims.length === 0) aimNote.textContent = "Visée non disponible pour ce jeu : pas de données fiables.";
    else aimNote.textContent = "";
  }

  function render(): void {
    const source = byId.get(sourceSelect.value);
    const badge = source ? unverifiedBadge(source) : null;
    sourceBadge.replaceChildren(...(badge ? [badge] : []));

    const target = currentTarget();
    const aim = target?.aims.find((a) => a.id === aimSelect.value);
    mdmSelect.disabled = !aim;
    screenSelect.disabled = !aim;

    const sensValue = check(sens, parseSens(sens.input.value));
    const dpiValue = check(dpi, parseDpi(dpi.input.value));
    const dpiTargetRaw = dpiTarget.input.value.trim();
    let dpiTargetValue = dpiValue;
    if (dpiTargetRaw === "") clearError(dpiTarget);
    else dpiTargetValue = check(dpiTarget, parseDpi(dpiTargetRaw));

    if (!source || sensValue === null || dpiValue === null || dpiTargetValue === null) {
      result.replaceChildren();
      return;
    }

    const cm = el("p", { className: "result-cm", textContent: formatCm(cmPer360(source.yaw, sensValue, dpiValue)) });
    const targets = target ? [target] : games;
    const rows = convertToAll(targets, source, sensValue, dpiValue, dpiTargetValue);

    if (target && rows[0]) {
      const targetBadge = unverifiedBadge(target);
      const mdm = MDM_PRESETS[Number(mdmSelect.value)] ?? 0;
      const screen = SCREEN_FORMATS[Number(screenSelect.value)] ?? SCREEN_FORMATS[0];
      result.replaceChildren(
        el("p", { className: "result-label", textContent: `${target.name} — hipfire` }),
        el("p", { className: "result-sens" }, [
          el("span", { textContent: formatSens(rows[0].sens) }),
          ...(targetBadge ? [targetBadge] : []),
        ]),
        cm,
        ...(aim ? aimResult(target, aim, mdm, screen.ratio) : []),
      );
      return;
    }

    const body = el(
      "tbody",
      {},
      rows.map(({ game, sens: converted }) => {
        const rowBadge = unverifiedBadge(game);
        return el("tr", {}, [
          el("td", {}, [el("span", { textContent: game.name }), ...(rowBadge ? [rowBadge] : [])]),
          el("td", { className: "num", textContent: formatSens(converted) }),
        ]);
      }),
    );
    const head = el("thead", {}, [
      el("tr", {}, [el("th", { textContent: "Jeu" }), el("th", { className: "num", textContent: "Sensibilité" })]),
    ]);
    result.replaceChildren(cm, el("table", { className: "result-table" }, [head, body]));
  }

  targetSelect.addEventListener("input", refreshAims);
  for (const control of [sourceSelect, targetSelect, aimSelect, mdmSelect, screenSelect, sens.input, dpi.input, dpiTarget.input]) {
    control.addEventListener("input", render);
  }
  refreshAims();
  render();

  return el("section", { className: "converter" }, [
    el("h2", { textContent: "Convertisseur" }),
    el("div", { className: "form" }, [
      el("div", { className: "form-row" }, [labeled("source-game", "Jeu source", sourceSelect), sourceBadge]),
      el("div", { className: "form-row" }, [sens.wrapper, dpi.wrapper]),
      el("div", { className: "form-row" }, [labeled("target-game", "Jeu cible", targetSelect), dpiTarget.wrapper]),
      el("div", { className: "form-row" }, [
        el("div", { className: "field" }, [el("label", { htmlFor: "aim", textContent: "Visée" }), aimSelect, aimNote]),
        labeled("mdm", "Méthode MDM", mdmSelect),
        labeled("screen", "Format d'écran", screenSelect),
      ]),
    ]),
    result,
  ]);
}
