import gamesJson from "./converter/games.json";
import { parseGames } from "./converter/schema";
import { converterView } from "./ui/converterView";
import { el } from "./ui/dom";
import { verifyView, type TabView } from "./ui/verifyView";

interface Tab {
  label: string;
  view: TabView;
}

function tabs(items: Tab[]): HTMLElement {
  const content = el("div");
  let active: Tab | undefined;
  const buttons = items.map((tab) => {
    const button = el("button", { type: "button", className: "tab", textContent: tab.label });
    button.addEventListener("click", () => select(tab));
    return button;
  });

  function select(tab: Tab): void {
    if (tab === active) return;
    active?.view.deactivate();
    active = tab;
    items.forEach((item, i) => buttons[i]?.setAttribute("aria-selected", String(item === tab)));
    content.replaceChildren(tab.view.element);
    tab.view.activate();
  }

  const first = items[0];
  if (first) select(first);
  return el("div", {}, [el("nav", { className: "tabs" }, buttons), content]);
}

function mount(root: HTMLElement): void {
  try {
    const games = parseGames(gamesJson);
    const converter: TabView = { element: converterView(games), activate() {}, deactivate() {} };
    root.replaceChildren(
      el("main", { className: "shell" }, [
        el("h1", { textContent: "Sens Finder" }),
        tabs([
          { label: "Convertisseur", view: converter },
          { label: "Vérification cm/360", view: verifyView() },
        ]),
      ]),
    );
  } catch (err) {
    root.replaceChildren(
      el("main", { className: "shell" }, [
        el("h1", { textContent: "Sens Finder" }),
        el("pre", { className: "fatal", textContent: err instanceof Error ? err.message : String(err) }),
      ]),
    );
  }
}

const root = document.getElementById("app");
if (!root) throw new Error("#app element missing from index.html");
mount(root);
