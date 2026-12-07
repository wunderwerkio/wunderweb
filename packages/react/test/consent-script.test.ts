// The consent client script as inlined into a page: minified (no tab,
// newline or comment, a size cap) and still working, both parts run in
// jsdom like in a browser: Consent Mode default first, vendor scripts only
// after the load event, the banner's "accept all" granting and queueing the
// Pixel. The Astro browser test covers the full page in Chrome.

import { type ConsentConfig, pageConsent } from "@wunderweb/core/consent";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { consentHeadScript, consentScript } from "../src/index.js";

const CONFIG: ConsentConfig = {
	version: 1,
	hosts: ["example.com"],
	categories: {
		statistics: ["analytics_storage"],
		marketing: ["ad_storage", "ad_user_data", "ad_personalization"],
		media: [],
	},
	vendors: {
		google: { ids: ["G-TEST123", "AW-123456789"] },
		meta: { id: "1234567890", category: "marketing" },
	},
};

const head = (config: ConsentConfig = CONFIG) =>
	consentHeadScript(pageConsent(config, "de", (u) => u));

/**
 * Paint Timing in the page (jsdom has none): `none` no API, `before` the
 * first paint is in the timeline already, `later` it comes with `paint()`.
 */
type Paint = "none" | "before" | "later";

/** A JSDOM window as the tests use it. */
type Win = JSDOM["window"];

/** A page with both parts and a banner with "accept all", on example.com. */
function page(
	config: ConsentConfig = CONFIG,
	{
		paint = "none",
		visible = false,
		idleNever = false,
	}: {
		paint?: Paint;
		visible?: boolean;
		/** A requestIdleCallback that never calls back (a starved page). */
		idleNever?: boolean;
	} = {},
) {
	const entries: { entryType: string; name: string }[] = [];
	const observers: (() => void)[] = [];
	// The paint fallback's timer, run by the test instead of after 3 s.
	const fallbacks: (() => void)[] = [];
	const dom = new JSDOM(
		`<!doctype html><html><head><script>${head(config)}</script></head><body>
<div id="wc-consent-banner" hidden><button data-wc-consent-action="accept">Alle akzeptieren</button></div>
<script>${consentScript}</script><p>content</p></body></html>`,
		{
			url: "https://example.com/",
			runScripts: "dangerously",
			// jsdom's document is hidden ("prerender") unless visual.
			pretendToBeVisual: visible,
			beforeParse(win: Win) {
				if (idleNever) {
					Object.assign(win, { requestIdleCallback: () => 0 });
				}
				const timeout = win.setTimeout;
				win.setTimeout = ((fn: () => void, ms?: number) => {
					if (ms === 3000) {
						fallbacks.push(fn);
						return 0;
					}
					return timeout(fn, ms);
				}) as typeof win.setTimeout;
				if (paint === "none") {
					return;
				}
				if (paint === "before") {
					entries.push({ entryType: "paint", name: "first-paint" });
				}
				Object.assign(win.performance, {
					getEntriesByType: (type: string) =>
						entries.filter((e) => e.entryType === type),
				});
				Object.assign(win, {
					PerformanceObserver: class {
						static supportedEntryTypes: string[] = ["paint", "resource"];
						#fn: () => void;
						constructor(fn: () => void) {
							this.#fn = fn;
						}
						observe() {
							observers.push(() => this.#fn());
						}
					},
				});
			},
		},
	);
	const w = dom.window as unknown as Window & {
		dataLayer: ArrayLike<unknown>[];
		fbq?: { queue: ArrayLike<unknown>[] };
	};
	return {
		w,
		layer: () => Array.from(w.dataLayer, (a) => Array.from(a)),
		srcs: () =>
			Array.from(w.document.querySelectorAll("script[src]"), (s) =>
				s.getAttribute("src"),
			),
		/** The browser reports the first paint. */
		paint: () => {
			entries.push({ entryType: "paint", name: "first-paint" });
			for (const fn of observers) {
				fn();
			}
		},
		/** The paint fallback's timer fires. */
		fallback: () => {
			for (const fn of fallbacks.splice(0)) {
				fn();
			}
		},
		/** The page goes to the background. */
		hide: () => {
			Object.defineProperty(w.document, "hidden", { value: true });
			w.document.dispatchEvent(new dom.window.Event("visibilitychange"));
		},
	};
}

/** After the load event and the idle callback (setTimeout in jsdom). */
async function loaded(w: Window) {
	if (w.document.readyState !== "complete") {
		await new Promise((r) => w.addEventListener("load", r, { once: true }));
	}
	await new Promise((r) => setTimeout(r, 50));
}

const GTAG = "https://www.googletagmanager.com/gtag/js?id=G-TEST123";
const FBEVENTS = "https://connect.facebook.net/en_US/fbevents.js";

describe("consent client script", () => {
	it("is minified: no tab, newline or comment, small", () => {
		for (const script of [head(), consentScript]) {
			expect(script).not.toMatch(/[\t\n]/);
			// A comment: /* … */ or // (not the one in https://).
			expect(script).not.toMatch(/\/\*|(^|[^:])\/\//);
		}
		expect(head().length).toBeLessThan(2000);
		expect(consentScript.length).toBeLessThan(4500);
	});

	it("runs: default first, both configs, Google's tag only after the load event", async () => {
		const { w, layer, srcs } = page();
		expect(layer().slice(0, 3)).toEqual([
			[
				"consent",
				"default",
				{
					ad_storage: "denied",
					ad_user_data: "denied",
					ad_personalization: "denied",
					analytics_storage: "denied",
					wait_for_update: 500,
				},
			],
			["set", "ads_data_redaction", true],
			["set", "url_passthrough", true],
		]);
		expect(layer()[3]?.[0]).toBe("js");
		expect(layer().slice(4)).toEqual([
			["config", "G-TEST123"],
			["config", "AW-123456789"],
		]);
		expect(srcs()).toEqual([]);
		// No choice yet: the banner shows.
		expect(w.document.getElementById("wc-consent-banner")?.hidden).toBe(false);

		await loaded(w);
		expect(srcs()).toEqual([GTAG]);
	});

	it("accept all sends the granted update, queues the Pixel, loads fbevents.js after", async () => {
		const { w, layer, srcs } = page();
		await loaded(w);
		w.document
			.querySelector<HTMLElement>('[data-wc-consent-action="accept"]')
			?.click();
		expect(layer().at(-1)).toEqual([
			"consent",
			"update",
			{
				analytics_storage: "granted",
				ad_storage: "granted",
				ad_user_data: "granted",
				ad_personalization: "granted",
			},
		]);
		expect(Array.from(w.fbq?.queue ?? [], (a) => Array.from(a))).toEqual([
			["init", "1234567890"],
			["track", "PageView"],
		]);
		await loaded(w);
		expect(srcs()).toEqual([GTAG, FBEVENTS]);
		expect(w.document.getElementById("wc-consent-banner")?.hidden).toBe(true);
	});

	it("load: eager adds Google's tag at once", () => {
		const { srcs } = page({ ...CONFIG, load: "eager" });
		expect(srcs()).toEqual([GTAG]);
	});
});

// `idle` also waits for the page's first paint (ADR 0005, amendment
// 2026-12-07): never in front of it, and the tag is always added.
describe("vendor scripts after the first paint", () => {
	it("paint already happened: no wait after the load event", async () => {
		const { w, srcs } = page(CONFIG, { paint: "before", visible: true });
		await loaded(w);
		expect(srcs()).toEqual([GTAG]);
	});

	it("paint comes later: the tag waits for it, then the idle step", async () => {
		const { w, srcs, paint } = page(CONFIG, { paint: "later", visible: true });
		await loaded(w);
		expect(srcs()).toEqual([]);
		paint();
		// The idle step after the paint (setTimeout in jsdom).
		expect(srcs()).toEqual([]);
		await loaded(w);
		expect(srcs()).toEqual([GTAG]);
	});

	it("the Pixel waits for the same paint", async () => {
		const { w, srcs, paint } = page(CONFIG, { paint: "later", visible: true });
		await loaded(w);
		w.document
			.querySelector<HTMLElement>('[data-wc-consent-action="accept"]')
			?.click();
		expect(w.fbq?.queue.length).toBe(2);
		await loaded(w);
		expect(srcs()).toEqual([]);
		paint();
		await loaded(w);
		expect(srcs()).toEqual([GTAG, FBEVENTS]);
	});

	it("hidden or prerendered document: the tag at the load event, no paint or idle wait", async () => {
		const { w, srcs } = page(CONFIG, {
			paint: "later",
			visible: false,
			idleNever: true,
		});
		expect(w.document.hidden).toBe(true);
		await new Promise((r) => w.addEventListener("load", r, { once: true }));
		expect(srcs()).toEqual([GTAG]);
	});

	it("the page turns hidden while waiting: the tag at once, without the idle step", async () => {
		const { w, srcs, hide } = page(CONFIG, {
			paint: "later",
			visible: true,
			idleNever: true,
		});
		await loaded(w);
		expect(srcs()).toEqual([]);
		hide();
		expect(srcs()).toEqual([GTAG]);
	});

	it("a visible page keeps the idle step after the paint", async () => {
		const { w, srcs, paint } = page(CONFIG, {
			paint: "later",
			visible: true,
			idleNever: true,
		});
		await loaded(w);
		paint();
		await loaded(w);
		// The idle callback has not come (this browser never gives one).
		expect(srcs()).toEqual([]);
	});

	it("without Paint Timing: no wait, as before", async () => {
		const { w, srcs } = page(CONFIG, { paint: "none", visible: true });
		expect("PerformanceObserver" in w).toBe(false);
		await loaded(w);
		expect(srcs()).toEqual([GTAG]);
	});

	it("no paint reported: the fallback loads the tag, once", async () => {
		const { w, srcs, paint, fallback } = page(CONFIG, {
			paint: "later",
			visible: true,
		});
		await loaded(w);
		expect(srcs()).toEqual([]);
		fallback();
		await loaded(w);
		expect(srcs()).toEqual([GTAG]);
		// A paint after the fallback adds nothing.
		paint();
		await loaded(w);
		expect(srcs()).toEqual([GTAG]);
	});
});
