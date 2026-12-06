import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { adminBreadcrumb, adminPageLabel, adminRoutes, adminSidebar } from "@/admin/AdminRoutes";
import { messages } from "@/i18n/messages";
import { resolveHouseholdRoute } from "@/shell/routes";

/** Every source file under `src/client`, to find where each admin page is defined. */
function clientSources(dir = join(process.cwd(), "src/client")): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return clientSources(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

const sources = clientSources().map((path) => ({ path, text: readFileSync(path, "utf8") }));

/** Pattern contract N-4: one message key names an admin page in the sidebar, the breadcrumb and
 * the page title. */
describe("admin page names", () => {
  it("lists every registered page in exactly one sidebar group", () => {
    const sidebarPaths = adminSidebar.flatMap((section) => section.items.map((item) => item.path));
    expect([...sidebarPaths].sort()).toEqual(
      ["/admin", ...adminRoutes.map((route) => route.path)].sort()
    );
  });

  it("opens every page in the sidebar as an admin destination of the shell", () => {
    for (const { items } of adminSidebar) {
      for (const { path } of items) {
        expect(resolveHouseholdRoute(path).kind, path).toBe("admin");
      }
    }
  });

  it("uses the page's own key for its sidebar entry, breadcrumb step and AdminPage title", () => {
    for (const route of adminRoutes) {
      expect(adminPageLabel(route.path)).toBe(route.label);
      expect(adminBreadcrumb(route.path).at(-1)?.label).toBe(route.label);

      const definition = sources.find(({ text }) =>
        text.includes(`export function ${route.Component.name}(`)
      );
      expect(definition, route.Component.name).toBeDefined();
      expect(definition?.text, route.path).toContain(`t("${route.label}")`);
      // Pattern contract T-1: the title is the page's AdminPage header.
      expect(definition?.text, route.path).toMatch(/<AdminPage\b/);
    }
    expect(adminPageLabel("/admin")).toBe("admin.page.overview");
    expect(adminPageLabel("/admin/not-a-page")).toBeUndefined();
  });

  it("names pages plainly in both languages, without a Management suffix", () => {
    for (const key of [
      "admin.page.overview",
      ...adminRoutes.map((route) => route.label),
    ] as const) {
      for (const language of ["en", "es"] as const) {
        const name = messages[language][key];
        expect(name, `${language} ${key}`).toBeTruthy();
        expect(name).not.toMatch(/management|gestión/i);
      }
    }
  });
});
