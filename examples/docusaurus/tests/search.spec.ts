import { type Page, type Request, expect, test } from "@playwright/test";

// The example site searches the index "docs" of the org "example". The tests
// answer the API from here, so no request leaves the machine.
const INDEX_URL = "https://api.relevan.dev/v1/public/example/indexes/docs";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "POST, OPTIONS",
};

function searchResponse() {
  return {
    results: [
      {
        id: "page-install",
        score: 1,
        document: {
          url: "https://docs.example.com/docs/install",
          title: "Install",
          body: "Install version 1 of the example package with npm.",
          section: "Docs",
        },
        explanation: "",
        matchedFields: ["title"],
        matchedTerms: ["install"],
      },
      {
        id: "page-elsewhere",
        score: 0.5,
        document: {
          url: "https://other.example.org/install-guide",
          title: "Install guide elsewhere",
          body: "Another site.",
        },
        explanation: "",
        matchedFields: ["title"],
        matchedTerms: ["install"],
      },
    ],
    searchContext: { queryId: "query-1", sessionId: "session-1", totalHits: 2 },
  };
}

interface Api {
  searches: Request[];
  clicks: Request[];
}

async function answerApi(page: Page): Promise<Api> {
  const api: Api = { searches: [], clicks: [] };
  await page.route(`${INDEX_URL}/**`, async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS });
      return;
    }
    if (request.url().endsWith("/search")) {
      api.searches.push(request);
      await route.fulfill({ json: searchResponse(), headers: CORS });
      return;
    }
    if (request.url().endsWith("/feedback")) {
      api.clicks.push(request);
      await route.fulfill({ status: 202, json: { ok: true }, headers: CORS });
      return;
    }
    await route.fulfill({ status: 404, headers: CORS });
  });
  return api;
}

async function search(page: Page, query: string) {
  await page
    .getByRole("button", { name: /search/i })
    .first()
    .click();
  await page.getByRole("searchbox").fill(query);
  await expect(page.getByRole("option", { name: /Install guide elsewhere/ })).toBeVisible();
}

test("searches the index for the version and the language of the page", async ({ page }) => {
  const api = await answerApi(page);
  await page.goto("/docs/next/intro");
  await search(page, "install");

  const body: unknown = api.searches.at(-1)?.postDataJSON();
  expect(body).toMatchObject({
    query: "install",
    filters: [
      { field: "version", notValues: ["1.x"] },
      { field: "lang", notValues: ["fr"] },
    ],
  });
  expect(api.searches.at(-1)?.headers()["x-relevan-integration"]).toMatch(/^docusaurus\//);
  await expect(page.getByText("Powered by Relevan")).toBeVisible();
  await expect(page.locator(".DocSearch-Logo")).toBeHidden();
});

test("keeps the latest version on a page that is not a docs page", async ({ page }) => {
  const api = await answerApi(page);
  await page.goto("/fr/");
  await search(page, "install");

  expect(api.searches.at(-1)?.postDataJSON()).toMatchObject({
    filters: [
      { field: "version", notValues: ["current", "next"] },
      { field: "lang", notValues: ["en"] },
    ],
  });
});

test("opens a picked result through the router and sends the click", async ({ page }) => {
  const api = await answerApi(page);
  await page.goto("/docs/next/intro");
  await page.evaluate(() => {
    Object.assign(window, { pageLoadMarker: true });
  });
  await search(page, "install");

  const result = page
    .getByRole("option", { name: /^Install/ })
    .getByRole("link")
    .first();
  await expect(result).toHaveAttribute("href", "/docs/install");
  await result.click();

  await expect(page).toHaveURL("/docs/install");
  await expect(page.getByRole("heading", { level: 1, name: "Install" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toBeHidden();
  // The marker survives only when the router opened the page, with no page load.
  expect(await page.evaluate(() => "pageLoadMarker" in window)).toBe(true);
  await expect.poll(() => api.clicks.length).toBe(1);
  expect(api.clicks[0]?.postDataJSON()).toMatchObject({
    actionName: "click",
    queryId: "query-1",
    objectId: "page-install",
    position: 0,
  });
});

test("opens the active result on Enter and sends the click", async ({ page }) => {
  const api = await answerApi(page);
  await page.goto("/");
  // The shortcut works once the page is hydrated, so it is pressed until the modal opens.
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByRole("searchbox")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("searchbox").fill("install");
  await expect(page.getByRole("option", { name: /Install guide elsewhere/ })).toBeVisible();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/docs/install");
  await expect.poll(() => api.clicks.length).toBe(1);
  expect(api.clicks[0]?.postDataJSON()).toMatchObject({ objectId: "page-install", position: 0 });
});

test("keeps the URL of a result on another site", async ({ page }) => {
  await answerApi(page);
  await page.goto("/");
  await search(page, "install");
  await expect(
    page.getByRole("option", { name: /Install guide elsewhere/ }).getByRole("link"),
  ).toHaveAttribute("href", "https://other.example.org/install-guide");
});

test("serves the well-known verification file", async ({ request }) => {
  const response = await request.get("/.well-known/relevan-verify.txt");
  expect(response.ok()).toBe(true);
  expect(await response.text()).toBe("relevan-verify=example-token\n");
});
