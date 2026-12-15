import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const html = readFileSync(path.resolve(__dirname, "../../docs/index.html"), "utf8");
const body = /<body>([\s\S]*)<script>/.exec(html)?.[1] ?? "";
const script = /<script>([\s\S]*)<\/script>/.exec(html)?.[1] ?? "";

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const text = (id: string) => document.getElementById(id)?.textContent ?? "";

function set(id: string, value: string) {
  const el = field(id);
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function fill(name: string, reach: string, impact: string, confidence: string, effort: string) {
  set("name", name);
  set("reach", reach);
  set("impact", impact);
  set("confidence", confidence);
  set("effort", effort);
}

const add = () => field("add").click();
const rows = () =>
  Array.from(document.querySelectorAll("#backlog tr")).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent),
  );

describe("RICE Prioritization Tool", () => {
  beforeEach(() => {
    document.body.innerHTML = body;
    new Function(script)();
  });

  it("starts empty with no score and Add feature disabled", () => {
    expect(text("score")).toBe("—");
    expect(field("add").disabled).toBe(true);
    expect(document.getElementById("empty")?.hidden).toBe(false);
    expect(rows()).toHaveLength(0);
  });

  it.each([
    ["Onboarding", "1000", "3", "80", "2", "1,200.00"],
    ["AI Assistant", "800", "2", "80", "4", "320.00"],
    ["Dark Mode", "600", "1", "80", "2", "240.00"],
  ])("scores %s as %s", (name, reach, impact, confidence, effort, expected) => {
    fill(name, reach, impact, confidence, effort);
    expect(text("score")).toBe(expected);
    expect(field("add").disabled).toBe(false);
  });

  it.each([
    ["reach", "-5"],
    ["reach", "10.5"],
    ["reach", "abc"],
    ["effort", "0"],
    ["effort", "1.5"],
    ["effort", "-2"],
  ])("does not calculate when %s is %s", (id, value) => {
    fill("Feature", "1000", "3", "80", "2");
    set(id, value);
    expect(text("score")).toBe("—");
    expect(text(`${id}-error`)).not.toBe("");
    expect(field("add").disabled).toBe(true);
  });

  it("accepts an effort of 0.5 and a reach of 0", () => {
    fill("Feature", "100", "1", "100", "0.5");
    expect(text("score")).toBe("200.00");
    set("reach", "0");
    expect(text("score")).toBe("0.00");
  });

  it("keeps Add feature disabled without a feature name", () => {
    fill("  ", "1000", "3", "80", "2");
    expect(text("score")).toBe("1,200.00");
    expect(field("add").disabled).toBe(true);
  });

  it("adds features, ranks them by score and draws proportional bars", () => {
    fill("Dark Mode", "600", "1", "80", "2");
    add();
    fill("Onboarding", "1000", "3", "80", "2");
    add();
    fill("AI Assistant", "800", "2", "80", "4");
    add();
    fill("Nobody", "0", "3", "100", "1");
    add();

    expect(rows()).toEqual([
      ["01Onboarding", "1,000", "3", "80%", "2", "1,200.00"],
      ["02AI Assistant", "800", "2", "80%", "4", "320.00"],
      ["03Dark Mode", "600", "1", "80%", "2", "240.00"],
      ["04Nobody", "0", "3", "100%", "1", "0.00"],
    ]);

    const widths = Array.from(document.querySelectorAll<HTMLElement>(".bar-fill")).map((b) =>
      parseFloat(b.style.width),
    );
    expect(widths[0]).toBe(100);
    expect(widths[1]).toBeCloseTo((320 / 1200) * 100);
    expect(widths[2]).toBe(20);
    expect(widths[3]).toBe(0);

    // Calculator is cleared for the next feature.
    expect(field("name").value).toBe("");
    expect(field("impact").value).toBe("");
    expect(text("score")).toBe("—");
  });

  it("sorts by the unrounded score", () => {
    fill("Lower", "1", "1", "100", "3"); // 0.3333…
    add();
    fill("Higher", "1001", "1", "100", "3000"); // 0.33366…
    add();
    expect(rows().map((r) => r[0])).toEqual(["01Higher", "02Lower"]);
  });

  it("Reset clears the calculator but keeps the backlog", () => {
    fill("Onboarding", "1000", "3", "80", "2");
    add();
    fill("Draft", "abc", "2", "50", "0");
    field("reset").click();

    expect(field("name").value).toBe("");
    expect(field("reach").value).toBe("");
    expect(text("score")).toBe("—");
    expect(text("reach-error")).toBe("");
    expect(text("effort-error")).toBe("");
    expect(rows()).toHaveLength(1);
  });
});
