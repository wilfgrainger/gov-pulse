// @vitest-environment jsdom
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GOV_DATA_DIRECTORY } from "@/app/lib/govDataDirectory";
import { COVERS, escapeHtml, renderData, renderSite, scriptHashes } from "@/directory/render.mjs";

const entries = GOV_DATA_DIRECTORY.flatMap((c) => c.entries);
const site = renderSite(GOV_DATA_DIRECTORY);
const ORIGIN = "https://public-data.org";

function load(html: string) {
  return new DOMParser().parseFromString(html, "text/html");
}

// Minimal RFC 4180 parser so the CSV test does not trust the renderer's own quoting.
function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && text[i + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

/** Mounts the home page into the jsdom document at `search` and runs its inline script. */
function boot(search = "") {
  history.replaceState(null, "", `/${search}`);
  document.documentElement.innerHTML = site["index.html"].replace(/^<!doctype html>\s*<html[^>]*>/i, "").replace(/<\/html>\s*$/, "");
  const script = document.querySelector("script:not([type])")?.textContent ?? "";
  expect(script).not.toBe("");
  new Function(script)();
  const q = document.getElementById("q") as HTMLInputElement;
  const official = document.getElementById("official") as HTMLInputElement;
  return {
    q,
    official,
    type(value: string) {
      q.value = value;
      q.dispatchEvent(new Event("input"));
    },
    setOfficial(on: boolean) {
      official.checked = on;
      official.dispatchEvent(new Event("change"));
    },
    nation: (slug: string) => document.querySelector<HTMLButtonElement>(`[data-nation="${slug}"]`)!,
    access: (slug: string) => document.querySelector<HTMLButtonElement>(`[data-access-filter="${slug}"]`)!,
    visible: () => [...document.querySelectorAll<HTMLElement>("[data-entry]")].filter((el) => !el.hidden).map((el) => el.dataset.entry!),
    status: () => document.getElementById("status-text")!.textContent ?? "",
    reset: document.getElementById("reset") as HTMLButtonElement,
    clear: document.getElementById("clear") as HTMLButtonElement,
    badge: document.getElementById("filters-count") as HTMLElement,
  };
}

const searchText = (id: string) => document.querySelector<HTMLElement>(`[data-entry="${id}"]`)!.dataset.search!;
const allIds = entries.map((e) => e.id);

describe("directory site", () => {
  it("renders every entry as a link to its publisher, without JavaScript", () => {
    const doc = load(site["index.html"]);
    const rendered = [...doc.querySelectorAll<HTMLElement>("[data-entry]")];
    expect(rendered.map((el) => el.dataset.entry)).toEqual(entries.map((e) => e.id));
    for (const entry of entries) {
      const link = doc.querySelector(`[data-entry="${entry.id}"] h3 a`);
      expect(link?.getAttribute("href"), entry.id).toBe(entry.url);
    }
    expect(doc.querySelectorAll("[data-category]").length).toBe(GOV_DATA_DIRECTORY.length);
  });

  it("labels independent tools and keeps them out of the official count", () => {
    const doc = load(site["index.html"]);
    const independent = entries.filter((e) => e.owner === "independent");
    for (const entry of independent) expect(doc.querySelector(`[data-entry="${entry.id}"] .tag--independent`), entry.id).not.toBeNull();
    expect(doc.querySelectorAll(".tag--independent").length).toBe(independent.length);
    expect(doc.querySelector(".stats li b")?.textContent).toBe(String(entries.length - independent.length));
  });

  it("tags each entry with every nation its coverage serves", () => {
    const doc = load(site["index.html"]);
    for (const entry of entries) {
      const nations = doc.querySelector<HTMLElement>(`[data-entry="${entry.id}"]`)?.dataset.nations?.split(" ");
      expect(nations, entry.id).toEqual(COVERS[entry.coverage].map((n: string) => n.toLowerCase().replaceAll(" ", "-")));
    }
  });

  it("makes no third-party requests and sends a restrictive CSP", () => {
    const html = site["index.html"];
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+rel="stylesheet"/i);
    expect(html).not.toMatch(/googleapis|gtag|analytics|cookie/i);
    expect(site._headers).toContain("default-src 'none'");
    expect(site._headers).toContain("frame-ancestors 'none'");
  });

  it("escapes text so directory content cannot inject markup", () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
    const hostile = [{ id: "c", title: "<b>t</b>", summary: "s", entries: [{ ...entries[0], id: "x", name: '<img src=x onerror="alert(1)">' }] }];
    const doc = load(renderSite(hostile)["index.html"]);
    expect(doc.querySelector("img")).toBeNull();
    expect(doc.querySelector("h2 b")).toBeNull();
  });

  it("ships discovery files and redirects the old directory path home", () => {
    expect(site["robots.txt"]).toContain("Sitemap: https://public-data.org/sitemap.xml");
    expect(site["sitemap.xml"]).toContain("<loc>https://public-data.org/</loc>");
    expect(site._redirects).toContain("/find-data/ / 301");
    expect(load(site["404.html"]).querySelector("h1")?.textContent).toMatch(/isn't here/);
  });
});

describe("directory site head, headers and structured data", () => {
  it("hashes the inline script into script-src without 'unsafe-inline'", () => {
    const csp = /Content-Security-Policy: (.+)/.exec(site._headers)?.[1] ?? "";
    const scriptSrc = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src")) ?? "";
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    const hashes = scriptHashes(site["index.html"]);
    expect(hashes.length).toBe(1);
    // Independently hash the executable script as the browser sees it.
    const inline = load(site["index.html"]).querySelector("script:not([type])")?.textContent ?? "";
    const expected = `'sha256-${createHash("sha256").update(inline).digest("base64")}'`;
    expect(hashes).toEqual([expected]);
    expect(scriptSrc.split(/\s+/)).toContain(expected);
  });

  it("sends HSTS and the other hardening headers", () => {
    expect(site._headers).toMatch(/Strict-Transport-Security: max-age=\d+/);
    expect(site._headers).toContain("X-Content-Type-Options: nosniff");
    expect(site._headers).toContain("X-Frame-Options: DENY");
  });

  it("publishes valid JSON-LD with a site search and an item list of every entry", () => {
    const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(site["index.html"])?.[1] ?? "";
    expect(raw).not.toBe("");
    expect(raw).not.toContain("<");
    const data = JSON.parse(raw);
    const graph: Array<Record<string, unknown>> = data["@graph"];
    const website = graph.find((n) => n["@type"] === "WebSite") as { potentialAction: { "@type": string; target: string } };
    expect(website.potentialAction["@type"]).toBe("SearchAction");
    expect(website.potentialAction.target).toContain("{search_term_string}");
    const list = graph.find((n) => n["@type"] === "ItemList") as { numberOfItems: number; itemListElement: Array<{ url: string }> };
    expect(list.numberOfItems).toBe(entries.length);
    expect(list.itemListElement.map((i) => i.url)).toEqual(entries.map((e) => e.url));
  });

  it("escapes '<' in JSON-LD so data cannot close the script element", () => {
    const hostile = [{ id: "c", title: "t", summary: "s", entries: [{ ...entries[0], id: "x", name: "</script><script>alert(1)</script>" }] }];
    const html = renderSite(hostile)["index.html"];
    const raw = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
    expect(raw).not.toContain("<");
    expect(JSON.parse(raw)["@graph"][1].itemListElement[0].name).toBe("</script><script>alert(1)</script>");
  });

  it("advertises a large share card and keeps the 404 out of the index", () => {
    const home = load(site["index.html"]);
    expect(home.querySelector('meta[property="og:image"]')?.getAttribute("content")).toBe(`${ORIGIN}/og.png`);
    expect(home.querySelector('meta[name="twitter:card"]')?.getAttribute("content")).toBe("summary_large_image");
    expect(home.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(`${ORIGIN}/`);
    const missing = load(site["404.html"]);
    expect(missing.querySelector('meta[name="robots"]')?.getAttribute("content")).toMatch(/noindex/);
    expect(missing.querySelector('link[rel="canonical"]')).toBeNull();
    expect(missing.querySelector("script:not([type])")).toBeNull();
  });

  it("opens every publisher link without sending a referrer", () => {
    const doc = load(site["index.html"]);
    const links = [...doc.querySelectorAll<HTMLAnchorElement>("[data-entry] a[href^='http']")];
    expect(links.length).toBe(entries.length);
    for (const a of links) {
      const rel = (a.getAttribute("rel") ?? "").split(/\s+/);
      expect(rel, a.href).toContain("noreferrer");
      expect(rel, a.href).toContain("noopener");
    }
  });
});

describe("directory open data", () => {
  const data = renderData(GOV_DATA_DIRECTORY);

  it("exports JSON matching the directory", () => {
    const json = JSON.parse(data.json);
    expect(json.count).toBe(entries.length);
    expect(json.entries.length).toBe(entries.length);
    GOV_DATA_DIRECTORY.forEach((category) => {
      for (const entry of category.entries) {
        const row = json.entries.find((r: { id: string }) => r.id === entry.id);
        expect(row, entry.id).toMatchObject({
          name: entry.name,
          publisher: entry.publisher,
          url: entry.url,
          description: entry.description,
          coverage: entry.coverage,
          access: [...entry.access],
          owner: entry.owner,
          category: category.title,
          categoryId: category.id,
          nations: COVERS[entry.coverage],
        });
      }
    });
  });

  it("exports CSV with a header and one quoted row per entry", () => {
    expect(data.csv.endsWith("\r\n")).toBe(true);
    const lines = data.csv.split("\r\n").filter(Boolean);
    expect(lines.length).toBe(entries.length + 1);
    for (const line of lines.slice(1)) expect(line.startsWith('"') && line.endsWith('"'), line).toBe(true);
    const rows = parseCsv(data.csv);
    expect(rows[0]).toEqual(["id", "name", "publisher", "url", "description", "category", "coverage", "access", "owner"]);
    expect(rows.length).toBe(entries.length + 1);
    expect(rows.slice(1).map((r) => r[0])).toEqual(allIds);
    for (const row of rows) expect(row.length).toBe(9);
    const first = rows[1];
    expect(first[3]).toBe(entries[0].url);
    expect(first[7]).toBe(entries[0].access.join("; "));
  });

  it("neutralises spreadsheet formulas and escapes quotes in CSV cells", () => {
    const hostile = [{ id: "c", title: "@cat", summary: "s", entries: [{ ...entries[0], id: "=1+1", name: '+SUM(A1) "x"', publisher: "-2", description: "@cmd" }] }];
    const rows = parseCsv(renderData(hostile).csv);
    const [id, name, publisher, , description, category] = rows[1];
    expect(id).toBe("'=1+1");
    expect(name).toBe(`'+SUM(A1) "x"`);
    expect(publisher).toBe("'-2");
    expect(description).toBe("'@cmd");
    expect(category).toBe("'@cat");
  });
});

describe("directory browser filtering", () => {
  it("filters by search and nation in the browser", () => {
    const ui = boot();
    expect(document.documentElement.classList.contains("js")).toBe(true);
    expect(document.getElementById("finder")?.hidden).toBe(false);
    expect(ui.visible().length).toBe(entries.length);

    ui.type("house prices");
    expect(ui.visible()).toContain("ukhpi");
    expect(ui.visible()).not.toContain("hansard");

    ui.type("");
    ui.nation("northern-ireland").click();
    expect(ui.visible()).toContain("nisra");
    expect(ui.visible()).not.toContain("stat-xplore");
    expect(ui.status()).toMatch(/covering Northern Ireland/);

    ui.type("zzzz-nothing");
    expect(document.getElementById("empty")?.hidden).toBe(false);
  });

  it("narrows to an access route and toggles it off on a second click", () => {
    const ui = boot();
    const api = ui.access("api");
    api.click();
    expect(api.getAttribute("aria-pressed")).toBe("true");
    const withApi = entries.filter((e) => (e.access as readonly string[]).includes("API")).map((e) => e.id);
    expect(withApi.length).toBeGreaterThan(0);
    expect(ui.visible()).toEqual(withApi);
    expect(ui.status()).toMatch(/offering API/);
    api.click();
    expect(api.getAttribute("aria-pressed")).toBe("false");
    expect(ui.visible()).toEqual(allIds);
  });

  it("presses only one access route at a time", () => {
    const ui = boot();
    ui.access("api").click();
    ui.access("download").click();
    expect(ui.access("api").getAttribute("aria-pressed")).toBe("false");
    expect(ui.access("download").getAttribute("aria-pressed")).toBe("true");
    expect(ui.visible()).toEqual(entries.filter((e) => (e.access as readonly string[]).includes("Download")).map((e) => e.id));
  });

  it("hides independent tools with the official-only switch", () => {
    const ui = boot();
    ui.setOfficial(true);
    expect(ui.visible()).toEqual(entries.filter((e) => e.owner === "official").map((e) => e.id));
    for (const e of entries.filter((x) => x.owner === "independent")) expect(ui.visible()).not.toContain(e.id);
    expect(ui.status()).toMatch(/from official publishers/);
    ui.setOfficial(false);
    expect(ui.visible()).toEqual(allIds);
  });

  it.each([
    ["nhs", "health"],
    ["police", "crime"],
  ])("expands the everyday word %s to %s", (word, synonym) => {
    const ui = boot();
    ui.type(word);
    const visible = ui.visible();
    // Entries that only match through the synonym prove the expansion ran.
    const onlyViaSynonym = allIds.filter((id) => searchText(id).includes(synonym) && !searchText(id).includes(word));
    expect(onlyViaSynonym.length, `${synonym} entries without ${word}`).toBeGreaterThan(0);
    for (const id of onlyViaSynonym) expect(visible, id).toContain(id);
    for (const id of allIds.filter((x) => searchText(x).includes(word))) expect(visible, id).toContain(id);
  });

  it("tolerates one typo in a longer word", () => {
    const ui = boot();
    expect(allIds.some((id) => searchText(id).includes("schoools"))).toBe(false);
    ui.type("schoools");
    expect(ui.visible().length).toBeGreaterThan(0);
    for (const id of allIds.filter((x) => searchText(x).includes("schools"))) expect(ui.visible(), id).toContain(id);
    expect(document.getElementById("empty")?.hidden).toBe(true);
  });

  it("clears the query on Escape and with the clear button", () => {
    const ui = boot();
    ui.type("crime");
    expect(ui.clear.hidden).toBe(false);
    expect(ui.visible().length).toBeLessThan(entries.length);
    ui.q.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(ui.q.value).toBe("");
    expect(ui.visible()).toEqual(allIds);
    expect(ui.clear.hidden).toBe(true);

    ui.type("crime");
    ui.clear.click();
    expect(ui.q.value).toBe("");
    expect(ui.visible()).toEqual(allIds);
  });

  it("resets every filter and then hides the reset button", () => {
    const ui = boot();
    expect(ui.reset.hidden).toBe(true);
    ui.type("data");
    ui.nation("scotland").click();
    ui.access("api").click();
    ui.setOfficial(true);
    expect(ui.reset.hidden).toBe(false);
    ui.reset.click();
    expect(ui.q.value).toBe("");
    expect(ui.official.checked).toBe(false);
    expect(ui.nation("all").getAttribute("aria-pressed")).toBe("true");
    expect(ui.nation("scotland").getAttribute("aria-pressed")).toBe("false");
    expect(ui.access("api").getAttribute("aria-pressed")).toBe("false");
    expect(ui.visible()).toEqual(allIds);
    expect(ui.reset.hidden).toBe(true);
    expect(ui.badge.hidden).toBe(true);
    expect(location.search).toBe("");
    expect(document.querySelectorAll("[data-category][hidden]").length).toBe(0);
  });

  it("updates topic counts and disables empty topics", () => {
    const ui = boot();
    ui.access("request").click();
    let someEmpty = false;
    for (const category of GOV_DATA_DIRECTORY) {
      const n = category.entries.filter((e) => (e.access as readonly string[]).includes("Request")).length;
      const li = document.querySelector(`[data-toc="${category.id}"]`)!;
      const a = li.querySelector("a")!;
      expect(li.querySelector("span")?.textContent, category.id).toBe(String(n));
      expect(document.querySelector(`#${category.id} [data-category-count]`)?.textContent, category.id).toBe(String(n));
      expect((document.getElementById(category.id) as HTMLElement).hidden, category.id).toBe(n === 0);
      if (n === 0) {
        someEmpty = true;
        expect(li.hasAttribute("data-empty"), category.id).toBe(true);
        expect(a.getAttribute("aria-disabled"), category.id).toBe("true");
        expect(a.tabIndex, category.id).toBe(-1);
        const click = new MouseEvent("click", { bubbles: true, cancelable: true });
        a.dispatchEvent(click);
        expect(click.defaultPrevented, category.id).toBe(true);
      } else {
        expect(li.hasAttribute("data-empty"), category.id).toBe(false);
        expect(a.hasAttribute("aria-disabled"), category.id).toBe(false);
      }
    }
    expect(someEmpty).toBe(true);

    ui.access("request").click();
    for (const category of GOV_DATA_DIRECTORY) {
      const li = document.querySelector(`[data-toc="${category.id}"]`)!;
      expect(li.querySelector("span")?.textContent).toBe(String(category.entries.length));
      expect(li.hasAttribute("data-empty")).toBe(false);
      expect(li.querySelector("a")!.hasAttribute("tabindex")).toBe(false);
    }
  });

  it("applies filters from the URL on load and keeps the URL in step", () => {
    const ui = boot("?q=statistics&nation=scotland&access=download&official=1");
    expect(ui.q.value).toBe("statistics");
    expect(ui.nation("scotland").getAttribute("aria-pressed")).toBe("true");
    expect(ui.nation("all").getAttribute("aria-pressed")).toBe("false");
    expect(ui.access("download").getAttribute("aria-pressed")).toBe("true");
    expect(ui.official.checked).toBe(true);
    const visible = ui.visible();
    expect(visible.length).toBeGreaterThan(0);
    for (const id of visible) {
      const entry = entries.find((e) => e.id === id)!;
      expect(COVERS[entry.coverage], id).toContain("Scotland");
      expect(entry.access, id).toContain("Download");
      expect(entry.owner, id).toBe("official");
    }
    expect(ui.badge.textContent).toBe("3");
    expect(ui.status()).toMatch(/covering Scotland/);

    ui.type("census");
    const params = new URLSearchParams(location.search);
    expect(Object.fromEntries(params)).toEqual({ q: "census", nation: "scotland", access: "download", official: "1" });
  });

  it("ignores unknown URL filter values", () => {
    const ui = boot("?nation=atlantis&access=telepathy");
    expect(ui.nation("all").getAttribute("aria-pressed")).toBe("true");
    expect(ui.visible()).toEqual(allIds);
    expect(ui.reset.hidden).toBe(true);
  });

  it("describes the result in the status text", () => {
    const ui = boot();
    const official = entries.filter((e) => e.owner === "official").length;
    expect(ui.status()).toBe(`${entries.length} sources: ${official} official, ${entries.length - official} independent.`);
    expect(document.getElementById("status-text")?.getAttribute("role")).toBe("status");

    ui.nation("northern-ireland").click();
    ui.access("api").click();
    ui.setOfficial(true);
    ui.type("data");
    const n = ui.visible().length;
    expect(ui.status()).toBe(`${n} ${n === 1 ? "source" : "sources"} from official publishers covering Northern Ireland offering API matching ‘data’.`);

    ui.type("zzzz-nothing");
    expect(ui.status()).toMatch(/^0 sources /);
  });

  it("uses the singular for exactly one source", () => {
    const ui = boot();
    // Find a query that leaves exactly one entry: an entry name unique enough to match only itself.
    const unique = entries.find((e) => {
      ui.type(e.name);
      return ui.visible().length === 1;
    });
    expect(unique, "an entry whose name matches only itself").toBeDefined();
    ui.type(unique!.name);
    expect(ui.status()).toMatch(/^1 source matching/);
  });

  it("counts active filters on the mobile filters badge", () => {
    const ui = boot();
    expect(ui.badge.hidden).toBe(true);
    ui.nation("wales").click();
    expect(ui.badge.hidden).toBe(false);
    expect(ui.badge.textContent).toBe("1");
    ui.access("map").click();
    expect(ui.badge.textContent).toBe("2");
    ui.setOfficial(true);
    expect(ui.badge.textContent).toBe("3");
    ui.type("anything");
    expect(ui.badge.textContent).toBe("3");
    ui.nation("all").click();
    expect(ui.badge.textContent).toBe("2");

    const toggle = document.getElementById("filters-toggle")!;
    const panel = document.getElementById("filters")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    toggle.click();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel.classList.contains("is-open")).toBe(true);
    toggle.click();
    expect(panel.classList.contains("is-open")).toBe(false);
  });
});
