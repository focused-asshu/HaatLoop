import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { site } from "../../src/config/site";

test.each(["confirmation", "recovery"])(
  "%s template matches the HaatLoop auth flow",
  (name) => {
    const html = readFileSync("supabase/templates/" + name + ".html", "utf8");
    const page = new DOMParser().parseFromString(html, "text/html");
    const recovery = name === "recovery";
    expect(html.match(/\{\{[^{}]+\}\}/g)).toEqual([
      recovery ? "{{ .Token }}" : "{{ .ConfirmationURL }}",
    ]);
    expect(page.querySelector("h1")?.textContent).toBeTruthy();
    expect(page.body.textContent).toContain("HaatLoop");
    expect(page.querySelector("img,script,form")).toBeNull();
    expect(
      [...page.querySelectorAll("a")].map((a) => a.getAttribute("href")),
    ).toEqual([
      recovery ? site.url + "/account/recover" : "{{ .ConfirmationURL }}",
    ]);
    if (recovery) expect(page.body.textContent).toContain("{{ .Token }}");
  },
);
