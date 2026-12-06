/**
 * Plán do appky – Google Apps Script.
 *
 * Po každé změně v Google Tabulce „Publikační plán“ (a nejpozději každých 5 minut) pošle plán do appky
 * publikacni-plan.web.app. Appka ho pak ukáže bez „Připojit Google Tabulky“. Skript taky doplní ID řádkům,
 * které ho nemají, a zkrátí dlouhé odkazy, stejně jako to dělala appka.
 *
 * Návod na nastavení: publikacni-plan/README.md, oddíl „Plán do appky bez připojování“.
 * Tenhle soubor se vyrábí ze zdrojů v scripts/apps-script/plan-do-appky/ (npm run build:apps-script),
 * ručně ho neupravujte. Funkce ke spuštění: odeslat, nastavit, zastavit.
 */

var VERZE_SKRIPTU = '92483e6d'

function odeslat(e) { return PlanDoAppky.odeslat(e) }
function nastavit(e) { return PlanDoAppky.nastavit(e) }
function zastavit(e) { return PlanDoAppky.zastavit(e) }
function poZmene(e) { return PlanDoAppky.poZmene(e) }
function kontrola(e) { return PlanDoAppky.kontrola(e) }

var PlanDoAppky = (function(exports) {

Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
//#region src/lib/dates.ts
	const DAY = 864e5;
	function toISO(d) {
		return d.toISOString().slice(0, 10);
	}
	function fromISO(s) {
		return /* @__PURE__ */ new Date(`${s}T00:00:00Z`);
	}
	function iso(year, month0, day) {
		return toISO(new Date(Date.UTC(year, month0, day)));
	}
	const diffDays = (from, to) => Math.round((fromISO(to).getTime() - fromISO(from).getTime()) / DAY);
	const daysInMonth = (year, month0) => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
	const valid = (y, m, d) => {
		if (!(y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m - 1))) return null;
		return iso(y, m - 1, d);
	};
	/**
	* Reads a date the way the sheet shows it: '4. 11. 2026', '4.11.2026', '2026-11-04',
	* each optionally followed by a time. Returns null for anything else.
	*/
	function parseDate(raw) {
		if (typeof raw !== "string") return null;
		const s = raw.trim();
		let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
		if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3]));
		m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?:\s.*)?$/.exec(s);
		if (m) return valid(Number(m[3]), Number(m[2]), Number(m[1]));
		m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
		if (m) return valid(Number(m[3]), Number(m[2]), Number(m[1]));
		m = /^(\d{5})(?:[.,]\d+)?$/.exec(s);
		if (m && Number(m[1]) >= 36526 && Number(m[1]) <= 73415) return toISO(new Date(Date.UTC(1899, 11, 30) + Number(m[1]) * DAY));
		return null;
	}

//#endregion
//#region src/lib/parse.ts
/**
	* '118 756 Kč', '64,4', '27,3 %', '−1 200', '1.234,5' → number. Empty or non-numeric → null.
	* Spaces of any kind are thousands separators; a comma is the decimal mark.
	*/
	function parseNumber(raw) {
		if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
		if (typeof raw !== "string") return null;
		let s = raw.replace(/[−–]/g, "-").replace(/[^\d,.-]/g, "");
		if (!/\d/.test(s)) return null;
		const neg = s.startsWith("-");
		s = s.replace(/-/g, "");
		const comma = s.lastIndexOf(","), dot = s.lastIndexOf(".");
		if (comma >= 0 && dot >= 0) {
			const dec = Math.max(comma, dot);
			s = s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1);
		} else if (comma >= 0) s = s.replace(/,/g, (_, i) => i === comma ? "." : "");
		else if (dot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
		const n = Number(s);
		if (!Number.isFinite(n)) return null;
		return neg ? -n : n;
	}
	/** 'RS CZ, RS SK' → ['RS CZ', 'RS SK'] */
	function splitList(raw) {
		if (typeof raw !== "string") return [];
		return raw.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
	}
	/** Header and list values are compared without case, diacritics-sensitive, ignoring repeated spaces. */
	const norm = (s) => (typeof s === "string" ? s : "").replace(/\s+/g, " ").trim().toLowerCase();
	const nf0 = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 });
	/** Column letters for a zero-based index: 0 → A, 26 → AA */
	function colLetter(index) {
		let s = "";
		for (let n = index; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + n % 26) + s;
		return s;
	}
	/** A sheet name as it must appear in a range. */
	const sheetRef = (name) => `'${name.replace(/'/g, "''")}'`;

//#endregion
//#region src/lib/model.ts
	const emptyLinks = () => ({
		basecamp: "",
		products: "",
		birthSheet: "",
		graphics: "",
		sms: ""
	});
	/** Only web addresses are offered as clickable links; the old app left stray text in some link fields. */
	const isWebLink = (value) => /^https?:\/\/\S+$/i.test(value.trim());
	const SIGNIFICANT_DAY = "Významný den";
	/** Where a channel goes when neither the sheet nor the defaults give it a group. */
	const OTHER_CHANNELS = "Ostatní";
	/** Groups of the channels the plan has used so far; the sheet's column „Skupina kanálu“ overrides them. Same media as the filter views in the sheet. */
	const DEFAULT_CHANNEL_GROUPS = {
		"Newsletter a SMS": ["Newsletter", "SMS"],
		Instagram: [
			"IG - post",
			"IG - reels",
			"IG - stories",
			"IG - Influenceři",
			"IG - placený post",
			"IG - prodejna",
			"IG - smyslný dotek",
			"IG - kouzlo intimity"
		],
		"Web a e-shop": [
			"HP Banner",
			"Doprava zdarma",
			"WEB - A/B testy a změny",
			"Magazín - články"
		],
		"Výkon a partneři": [
			"Affiliate",
			"Referer",
			"PPC display",
			"Heureka Display",
			"Firmy.cz Display",
			"Google firmy"
		],
		Offline: [
			"Prodejny",
			"Eventy",
			"Podcasty",
			"Rádio",
			"TV",
			"Kino",
			"Billboardy"
		]
	};
	const key = (s) => s.replace(/\s+/g, " ").trim().toLocaleLowerCase("cs");
	const DEFAULT_GROUP_OF = new Map(Object.entries(DEFAULT_CHANNEL_GROUPS).flatMap(([group, channels]) => channels.map((c) => [key(c), group])));
	/**
	* Puts each channel into its group: the one the sheet names (`named`, by channel), else its default group, else Ostatní.
	* Groups come in the order their first channel has in the list, Ostatní last; channels keep the list's order.
	*/
	function groupChannels(channels, named = /* @__PURE__ */ new Map()) {
		const sheet = new Map([...named].map(([c, g]) => [key(c), g.trim()]));
		const groups = /* @__PURE__ */ new Map();
		for (const c of channels) {
			var _find, _groups$get;
			const name = sheet.get(key(c)) || DEFAULT_GROUP_OF.get(key(c)) || "Ostatní";
			const known = (_find = [...groups.keys()].find((g) => key(g) === key(name))) !== null && _find !== void 0 ? _find : name;
			groups.set(known, [...(_groups$get = groups.get(known)) !== null && _groups$get !== void 0 ? _groups$get : [], c]);
		}
		const all = [...groups].map(([name, cs]) => ({
			name,
			channels: cs
		}));
		return [...all.filter((g) => g.name !== OTHER_CHANNELS), ...all.filter((g) => g.name === OTHER_CHANNELS)];
	}
	/** The group of each channel, as the sheet or the defaults set it. */
	const groupOf = (groups) => new Map(groups.flatMap((g) => g.channels.map((c) => [c, g.name])));
	const DEFAULT_CHANNELS = [
		"Newsletter",
		"HP Banner",
		"SMS",
		"Doprava zdarma",
		"IG - post",
		"IG - reels",
		"IG - stories",
		"IG - Influenceři",
		"IG - prodejna",
		"IG - smyslný dotek",
		"IG - kouzlo intimity",
		"Magazín - články",
		"Affiliate",
		"Referer",
		"PPC display",
		"Heureka Display",
		"Firmy.cz Display",
		"Google firmy",
		"WEB - A/B testy a změny",
		"Prodejny",
		"Eventy",
		"Podcasty",
		"Rádio",
		"TV",
		"Kino",
		"Billboardy",
		"IG - placený post"
	];
	const DEFAULT_LISTS = {
		domains: [
			"Růžový Slon CZ",
			"Růžový Slon SK",
			"Růžový Slon HU",
			"Růžový Slon RO",
			"Růžový Slon SI",
			"Růžový Slon HR",
			"Růžový Slon BG",
			"Kondomshop CZ",
			"Kondomshop SK",
			"Flagranti CZ",
			"Flagranti SK"
		],
		channels: DEFAULT_CHANNELS,
		channelGroups: groupChannels(DEFAULT_CHANNELS),
		akceTypes: [
			"Hlavní kampaň",
			"Sekundární kampaň",
			"Vendor",
			"Kupon do objednávek",
			SIGNIFICANT_DAY
		],
		stores: [
			"Praha – Westfield Chodov",
			"Praha – Quadrio",
			"Praha – Štěrboholy",
			"Praha – Krakov",
			"Brno – Melody Mall",
			"Havířov",
			"Bratislava – Danubia",
			"Bratislava – Nivy"
		]
	};
	/** 'Růžový Slon CZ' → { brand: 'Růžový Slon', country: 'CZ' } */
	function splitDomain(domain) {
		const i = domain.lastIndexOf(" ");
		return i < 0 ? {
			brand: domain,
			country: ""
		} : {
			brand: domain.slice(0, i),
			country: domain.slice(i + 1)
		};
	}
	const uniq = (xs) => [...new Set(xs)];
	/** Domains grouped by brand, in list order. */
	function domainsByBrand(domains) {
		const groups = /* @__PURE__ */ new Map();
		for (const d of domains) {
			var _groups$get2;
			const { brand } = splitDomain(d);
			groups.set(brand, [...(_groups$get2 = groups.get(brand)) !== null && _groups$get2 !== void 0 ? _groups$get2 : [], d]);
		}
		return [...groups];
	}

//#endregion
//#region src/lib/sheetPlan.ts
/**
	* The plan lives in a Google spreadsheet: one row per publication, one row per plan item, and a small tab with the
	* choices offered in its drop-downs. This file turns the cells into the app's records. Columns are found by their
	* header, so people may move, add or hide columns in the sheet.
	*/
	const TABS = {
		publikace: "Publikace",
		akce: "Akce",
		seznamy: "Seznamy"
	};
	/** Header texts. Alternatives are accepted, so a renamed column keeps working. */
	const COL = {
		from: ["Od"],
		to: ["Do"],
		name: ["Název"],
		channel: ["Kanál", "Kanály"],
		moreChannels: ["Další kanály"],
		akce: ["Akce"],
		description: ["Popis"],
		ready: ["Připraveno"],
		type: ["Typ", "Typ akce"],
		benefit: [
			"Dárek / benefit",
			"Dárek",
			"Benefit"
		],
		info: ["Informace", "Informace o akci"],
		brandCost: ["Náklady Brand"],
		performanceCost: ["Náklady Performance"],
		indirectCost: ["Z toho vedlejší", "Vedlejší náklady"],
		costNote: ["Za co"],
		stores: ["Prodejny"],
		id: ["ID"]
	};
	const LINK_COLS = {
		basecamp: ["Basecamp"],
		products: ["Soupis produktů"],
		birthSheet: ["Rodný list", "Rodný list kampaně"],
		graphics: ["Grafika", "Grafika (Google disk)"],
		sms: ["Nastavení SMS", "SMS"]
	};
	/** The headers that must be there, or nothing in the tab can be read. */
	const REQUIRED = {
		Publikace: ["from", "name"],
		Akce: ["from", "name"]
	};
	/** The tab as read (header in row 1). Rows with nothing typed in them are left out; an unticked checkbox counts as nothing. */
	function toTable(grid) {
		var _grid$;
		const headers = ((_grid$ = grid[0]) !== null && _grid$ !== void 0 ? _grid$ : []).map((h) => String(h !== null && h !== void 0 ? h : ""));
		const rows = [];
		grid.slice(1).forEach((cells, i) => {
			const values = cells.map((c) => String(c !== null && c !== void 0 ? c : ""));
			if (values.some((c) => c.trim() !== "" && !/^(false|nepravda)$/i.test(c.trim()))) rows.push({
				row: i + 2,
				cells: values
			});
		});
		return {
			headers,
			rows
		};
	}
	/** Columns of the Akce tab with money: costs and what they are for. */
	const COST_KEYS = [
		"brandCost",
		"performanceCost",
		"indirectCost",
		"costNote"
	];
	/** Where the money columns are; only the people on the finance list see them in the copy the script sends. */
	const costColumns = (headers) => COST_KEYS.map((k) => findColumn(headers, COL[k])).filter((c) => c >= 0);
	function findColumn(headers, names) {
		const wanted = names.map(norm);
		const exact = headers.findIndex((h) => wanted.includes(norm(h)));
		if (exact >= 0) return exact;
		return headers.findIndex((h) => wanted.some((w) => norm(h).startsWith(`${w} (`)));
	}
	const YES = /^(true|pravda|ano|a|yes|x|1|✓|✔)$/i;
	const ALL = /^(vše|vse|všechny|vsechny|všechny země|all|ano|x|✓|✔)$/i;
	/** A date as typed or shown by the sheet; null when it is not one. */
	function sheetDate(raw) {
		var _parseDate;
		const s = raw.trim();
		if (!s) return null;
		return (_parseDate = parseDate(s)) !== null && _parseDate !== void 0 ? _parseDate : parseDate(s.replace(/\.(?=\d)/g, ". "));
	}
	/** Picks the list's spelling of a value typed in any case; unknown values stay as typed. */
	function canonical(values, known) {
		const byNorm = new Map(known.map((k) => [norm(k), k]));
		return uniq(values.map((v) => {
			var _byNorm$get;
			return (_byNorm$get = byNorm.get(norm(v))) !== null && _byNorm$get !== void 0 ? _byNorm$get : v;
		}));
	}
	/** Stable short code from text, for IDs of rows that have none yet. */
	function shortHash(text) {
		let h1 = 2166136261, h2 = 16777619;
		for (let i = 0; i < text.length; i++) {
			const c = text.charCodeAt(i);
			h1 = Math.imul(h1 ^ c, 16777619);
			h2 = Math.imul(h2 ^ c, 2246822519);
		}
		return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).toUpperCase().slice(0, 10);
	}
	/**
	* Lists of the drop-downs: one column per list, found by header. A missing or empty column falls back to the defaults.
	* „Skupina kanálu“ goes with „Kanály“ row by row: the group of the channel on the same row.
	*/
	function parseLists(grid) {
		var _grid$2;
		const headers = (_grid$2 = grid[0]) !== null && _grid$2 !== void 0 ? _grid$2 : [];
		const cell = (r, c) => {
			var _r$c;
			return c < 0 ? "" : String((_r$c = r[c]) !== null && _r$c !== void 0 ? _r$c : "").trim();
		};
		const column = (names, fallback) => {
			const c = findColumn(headers, names);
			const values = c < 0 ? [] : uniq(grid.slice(1).map((r) => cell(r, c)).filter(Boolean));
			return values.length ? values : fallback;
		};
		const channels = column(["Kanály"], DEFAULT_LISTS.channels);
		const channelCol = findColumn(headers, ["Kanály"]);
		const groupCol = findColumn(headers, [
			"Skupina kanálu",
			"Skupiny kanálů",
			"Skupina"
		]);
		const named = new Map(grid.slice(1).flatMap((r) => cell(r, channelCol) && cell(r, groupCol) ? [[cell(r, channelCol), cell(r, groupCol)]] : []));
		return {
			akceTypes: column(["Typy akcí", "Typy akce"], DEFAULT_LISTS.akceTypes),
			channels,
			channelGroups: groupChannels(channels, named),
			stores: column(["Prodejny"], DEFAULT_LISTS.stores),
			domains: column(["Značky a země", "Domény"], DEFAULT_LISTS.domains)
		};
	}
	function reader(table, cells, lists) {
		const at = (c) => {
			var _cells$c;
			return c < 0 ? "" : String((_cells$c = cells[c]) !== null && _cells$c !== void 0 ? _cells$c : "").trim();
		};
		const cols = /* @__PURE__ */ new Map();
		const col = (key, names) => {
			if (!cols.has(key)) cols.set(key, findColumn(table.headers, names));
			return cols.get(key);
		};
		return {
			get: (key) => at(col(key, COL[key])),
			link: (key) => at(col(`link:${key}`, LINK_COLS[key])),
			domains: () => domainsByBrand(lists.domains).flatMap(([brand, ofBrand]) => {
				const raw = at(col(`brand:${brand}`, [brand]));
				if (!raw) return [];
				if (ALL.test(raw)) return ofBrand;
				return splitList(raw).map((code) => {
					var _ofBrand$find;
					return (_ofBrand$find = ofBrand.find((d) => norm(d) === norm(`${brand} ${code}`))) !== null && _ofBrand$find !== void 0 ? _ofBrand$find : `${brand} ${code.toUpperCase()}`;
				});
			})
		};
	}
	/** Name and dates of a row, or what is wrong with them. */
	function dated(tab, row, r, problems) {
		const name = r.get("name");
		const fromRaw = r.get("from"), toRaw = r.get("to");
		const label = name || "(bez názvu)";
		const problem = (text) => {
			problems.push({
				tab,
				row,
				name: label,
				text,
				hidden: true
			});
			return null;
		};
		if (!name) return problem("chybí název");
		const dateFrom = sheetDate(fromRaw);
		if (!dateFrom) return problem(fromRaw ? `„${fromRaw}“ ve sloupci Od není datum` : "chybí datum Od");
		const dateTo = toRaw ? sheetDate(toRaw) : dateFrom;
		if (!dateTo) return problem(`„${toRaw}“ ve sloupci Do není datum`);
		if (dateTo < dateFrom) return problem("datum Do je dřív než Od");
		return {
			row,
			name,
			dateFrom,
			dateTo
		};
	}
	const links = (r) => {
		const l = emptyLinks();
		for (const key of Object.keys(l)) l[key] = r.link(key);
		return l;
	};
	/** Rows without an ID, or with one another row already has, get a stable new one; the app writes it into the sheet. */
	function idOf(tab, d, raw, seen, fills) {
		if (raw && !seen.has(raw)) {
			seen.add(raw);
			return raw;
		}
		let id = `${tab === TABS.akce ? "A" : "P"}-${shortHash(`${tab}|${d.row}|${d.name}|${d.dateFrom}`)}`;
		while (seen.has(id)) id += "X";
		seen.add(id);
		fills.push({
			tab,
			row: d.row,
			id,
			name: d.name,
			was: raw
		});
		return id;
	}
	const amount = (raw) => {
		var _parseNumber;
		return Math.max(0, Math.round((_parseNumber = parseNumber(raw)) !== null && _parseNumber !== void 0 ? _parseNumber : 0));
	};
	const missingColumns = (tab, table) => REQUIRED[tab].filter((k) => findColumn(table.headers, COL[k]) < 0).map((k) => ({
		tab,
		row: 0,
		name: "",
		text: `v listu chybí sloupec „${COL[k][0]}“`,
		hidden: true
	}));
	function parseAkce(table, lists, problems, fills) {
		const missing = missingColumns(TABS.akce, table);
		if (missing.length) {
			problems.push(...missing);
			return [];
		}
		const seen = /* @__PURE__ */ new Set();
		const out = [];
		const hasCosts = costColumns(table.headers).length > 0;
		for (const { row, cells } of table.rows) {
			const r = reader(table, cells, lists);
			const d = dated(TABS.akce, row, r, problems);
			if (!d) continue;
			const costs = hasCosts ? {
				brand: amount(r.get("brandCost")),
				performance: amount(r.get("performanceCost")),
				indirect: amount(r.get("indirectCost")),
				note: r.get("costNote")
			} : void 0;
			out.push({
				id: idOf(TABS.akce, d, r.get("id"), seen, fills),
				row,
				name: d.name,
				type: canonical([r.get("type") || "Bez typu"], lists.akceTypes)[0],
				dateFrom: d.dateFrom,
				dateTo: d.dateTo,
				domains: r.domains(),
				stores: canonical(splitList(r.get("stores")), lists.stores),
				benefit: r.get("benefit"),
				info: r.get("info"),
				links: links(r),
				costs
			});
		}
		return out;
	}
	/** Days between two date ranges; 0 when they overlap. */
	function gap(a, b) {
		if (a.dateFrom <= b.dateTo && b.dateFrom <= a.dateTo) return 0;
		return a.dateTo < b.dateFrom ? diffDays(a.dateTo, b.dateFrom) : diffDays(b.dateTo, a.dateFrom);
	}
	/** The plan item a publication names. Names repeat over the years (Black Friday), so the closest one in time wins. */
	function akceFor(name, pub, akce) {
		const same = akce.filter((a) => norm(a.name) === norm(name));
		if (!same.length) return null;
		return same.reduce((best, a) => gap(a, pub) < gap(best, pub) ? a : best);
	}
	function parsePublikace(table, lists, akce, problems, fills) {
		const missing = missingColumns(TABS.publikace, table);
		if (missing.length) {
			problems.push(...missing);
			return [];
		}
		const seen = /* @__PURE__ */ new Set();
		const out = [];
		for (const { row, cells } of table.rows) {
			var _parent$id;
			const r = reader(table, cells, lists);
			const d = dated(TABS.publikace, row, r, problems);
			if (!d) continue;
			const akceName = r.get("akce");
			const parent = akceName ? akceFor(akceName, d, akce) : null;
			if (akceName && !parent) problems.push({
				tab: TABS.publikace,
				row,
				name: d.name,
				text: `akce „${akceName}“ v listu Akce není, publikace se ukazuje bez ní`,
				hidden: false
			});
			out.push({
				id: idOf(TABS.publikace, d, r.get("id"), seen, fills),
				row,
				name: d.name,
				dateFrom: d.dateFrom,
				dateTo: d.dateTo,
				channels: canonical([...splitList(r.get("channel")), ...splitList(r.get("moreChannels"))], lists.channels),
				domains: r.domains(),
				stores: canonical(splitList(r.get("stores")), lists.stores),
				akceId: (_parent$id = parent === null || parent === void 0 ? void 0 : parent.id) !== null && _parent$id !== void 0 ? _parent$id : null,
				description: r.get("description"),
				links: links(r),
				ready: YES.test(r.get("ready"))
			});
		}
		return out;
	}
	/** Values used in the plan but missing from a list are added at its end, so the filters offer them too. */
	function withUsed(list, used) {
		const known = new Set(list.map(norm));
		return [...list, ...uniq(used.filter((u) => !known.has(norm(u)))).sort((a, b) => a.localeCompare(b, "cs"))];
	}
	const nextRow = (t) => Math.max(1, ...t.rows.map((r) => r.row)) + 1;
	/** The whole plan from the three tabs as read (displayed values, header in row 1). */
	function parsePlan(grids) {
		const base = parseLists(grids.seznamy);
		const problems = [];
		const fills = [];
		const akceTable = toTable(grids.akce);
		const pubTable = toTable(grids.publikace);
		const akce = parseAkce(akceTable, base, problems, fills);
		const publikace = parsePublikace(pubTable, base, akce, problems, fills);
		const items = [...akce, ...publikace];
		const channels = withUsed(base.channels, publikace.flatMap((p) => p.channels));
		return {
			publikace,
			akce,
			lists: {
				akceTypes: withUsed(base.akceTypes, akce.map((a) => a.type)),
				channels,
				channelGroups: groupChannels(channels, groupOf(base.channelGroups)),
				stores: withUsed(base.stores, items.flatMap((i) => i.stores)),
				domains: withUsed(base.domains, items.flatMap((i) => i.domains))
			},
			problems,
			fills,
			nextRow: {
				Publikace: nextRow(pubTable),
				Akce: nextRow(akceTable)
			}
		};
	}
	/** Ranges that are read in one call. */
	const PLAN_RANGES = [
		`${sheetRef(TABS.publikace)}!A1:AZ`,
		`${sheetRef(TABS.akce)}!A1:AZ`,
		`${sheetRef(TABS.seznamy)}!A1:Z`
	];
	/**
	* Where the IDs go and which of them may still be written. Rows may have been sorted or edited since the read, so
	* a row gets its ID only if it still has the same name and the same ID cell as when it was read.
	*/
	function idWrites(tab, headers, ids, names, fills) {
		var _ids$0$, _ids$, _names$0$, _names$;
		const idCol = findColumn(headers, COL.id), nameCol = findColumn(headers, COL.name);
		if (idCol < 0 || nameCol < 0) return null;
		if (findColumn([(_ids$0$ = (_ids$ = ids[0]) === null || _ids$ === void 0 ? void 0 : _ids$[0]) !== null && _ids$0$ !== void 0 ? _ids$0$ : ""], COL.id) < 0 || findColumn([(_names$0$ = (_names$ = names[0]) === null || _names$ === void 0 ? void 0 : _names$[0]) !== null && _names$0$ !== void 0 ? _names$0$ : ""], COL.name) < 0) return null;
		const ok = fills.filter((f) => {
			var _names, _ids$2, _ids;
			return f.tab === tab && norm((_names = names[f.row - 1]) === null || _names === void 0 ? void 0 : _names[0]) === norm(f.name) && String((_ids$2 = (_ids = ids[f.row - 1]) === null || _ids === void 0 ? void 0 : _ids[0]) !== null && _ids$2 !== void 0 ? _ids$2 : "").trim() === f.was;
		});
		if (!ok.length) return null;
		const byRow = new Map(ok.map((f) => [f.row, f.id]));
		const first = Math.min(...byRow.keys()), last = Math.max(...byRow.keys());
		const letter = colLetter(idCol);
		return {
			range: `${sheetRef(tab)}!${letter}${first}:${letter}${last}`,
			values: Array.from({ length: last - first + 1 }, (_, i) => {
				var _byRow$get;
				return [(_byRow$get = byRow.get(first + i)) !== null && _byRow$get !== void 0 ? _byRow$get : null];
			})
		};
	}
	/** Ranges of the ID and name columns of a tab, to check the rows again right before writing IDs. */
	function idCheckRanges(tab, headers) {
		const idCol = findColumn(headers, COL.id), nameCol = findColumn(headers, COL.name);
		if (idCol < 0 || nameCol < 0) return null;
		const col = (c) => `${sheetRef(tab)}!${colLetter(c)}1:${colLetter(c)}`;
		return [col(idCol), col(nameCol)];
	}
	/** The tabs whose link columns are read with the addresses behind their texts (same ranges as their values). */
	const LINK_RANGES = PLAN_RANGES.slice(0, 2);
	/** Columns of a tab that hold links, by header. */
	function linkColumns(headers) {
		return Object.values(LINK_COLS).flatMap((names) => {
			const col = findColumn(headers, names);
			return col < 0 ? [] : [{
				col,
				header: String(headers[col]).trim()
			}];
		});
	}
	/**
	* A link cell may show a short text (its column's name) with the address behind it. The parser needs the address,
	* so in link columns the text is swapped for the address behind it. Other columns keep their text.
	*/
	function withLinks(grid, links) {
		if (!links || !grid.length) return grid;
		const cols = linkColumns(grid[0]);
		if (!cols.length) return grid;
		return grid.map((row, r) => {
			if (r === 0) return row;
			let out = row;
			for (const { col } of cols) {
				var _links$r, _row$col;
				const url = (_links$r = links[r]) === null || _links$r === void 0 || (_links$r = _links$r[col]) === null || _links$r === void 0 ? void 0 : _links$r.trim();
				if (!url || !isWebLink(url) || url === String((_row$col = row[col]) !== null && _row$col !== void 0 ? _row$col : "").trim()) continue;
				if (out === row) out = [...row];
				while (out.length <= col) out.push("");
				out[col] = url;
			}
			return out;
		});
	}
	/** Link cells of a tab (as read, before `withLinks`) that hold nothing but a web address. */
	function longLinks(tab, grid) {
		var _grid$3;
		const cols = linkColumns((_grid$3 = grid[0]) !== null && _grid$3 !== void 0 ? _grid$3 : []);
		return grid.slice(1).flatMap((row, i) => cols.flatMap(({ col, header }) => {
			var _row$col2;
			const text = String((_row$col2 = row[col]) !== null && _row$col2 !== void 0 ? _row$col2 : "").trim();
			return isWebLink(text) ? [{
				tab,
				row: i + 2,
				col,
				url: text,
				label: header
			}] : [];
		}));
	}
	/** Range of one column of a tab, from its header down. */
	const columnRange = (tab, col) => `${sheetRef(tab)}!${colLetter(col)}1:${colLetter(col)}`;
	/**
	* The cells that may still be shortened: the column has the same header and the cell the same address as when they
	* were read. `columns` holds the columns read again right before writing, in the order of `cols`.
	*/
	function stillLong(links, cols, columns) {
		return links.filter((l) => {
			var _columns$cols$indexOf, _column$, _column$2, _column;
			const column = (_columns$cols$indexOf = columns[cols.indexOf(l.col)]) !== null && _columns$cols$indexOf !== void 0 ? _columns$cols$indexOf : [];
			return norm((_column$ = column[0]) === null || _column$ === void 0 ? void 0 : _column$[0]) === norm(l.label) && String((_column$2 = (_column = column[l.row - 1]) === null || _column === void 0 ? void 0 : _column[0]) !== null && _column$2 !== void 0 ? _column$2 : "").trim() === l.url;
		});
	}
	/** The spreadsheets.batchUpdate request that shows the column's name in the cell, with the address as its link. */
	const shortLinkRequest = (sheetId, l) => ({ updateCells: {
		range: {
			sheetId,
			startRowIndex: l.row - 1,
			endRowIndex: l.row,
			startColumnIndex: l.col,
			endColumnIndex: l.col + 1
		},
		rows: [{ values: [{
			userEnteredValue: { stringValue: l.label },
			textFormatRuns: [{
				startIndex: 0,
				format: { link: { uri: l.url } }
			}]
		}] }],
		fields: "userEnteredValue,textFormatRuns"
	} });

//#endregion
//#region src/lib/relay.ts
/**
	* The plan as the Apps Script "Plán do appky" sends it from the spreadsheet to Firestore, so the app can show it
	* without asking Google for the Sheets permission. The script reads the same ranges the app reads itself, fills
	* missing IDs and shortens links like the app does, and stores the answer in two Firestore documents: the plan for
	* the whole team without money, and the Akce tab with its money columns for the people on the finance list (the
	* same people who see plan_finance, see firestore.rules).
	* Script: scripts/apps-script/plan-do-appky/ (built into plan-do-appky.gs). App side: src/data/planRelay.ts.
	*/
	/** The spreadsheet that holds the plan. Its address is not a secret; who may open it is decided by Google sharing. */
	const PLAN_SHEET_ID = "1yxZsKDEdiimM7EjpYKb6mjRwLlYYR2P0MDaStclsSRU";
	/** Firebase project of the app; the script writes there. */
	const FIREBASE_PROJECT = "publikacni-plan";
	/** Firestore document with the plan without money (collection/document). */
	const RELAY_PATH = "plan_sheet/current";
	/** Firestore document with the Akce tab including its money columns; only the finance list may read it. */
	const RELAY_COSTS_PATH = "plan_sheet/naklady";
	const drop = (grid, cols) => grid.map((r) => r.filter((_, i) => !cols.includes(i)));
	/** The plan for the whole team (Akce without the money columns) and the Akce tab for the finance list. */
	function splitCosts(plan) {
		var _plan$akce$;
		const cols = costColumns((_plan$akce$ = plan.akce[0]) !== null && _plan$akce$ !== void 0 ? _plan$akce$ : []);
		return {
			open: {
				...plan,
				akce: drop(plan.akce, cols),
				links: [plan.links[0], plan.links[1] && drop(plan.links[1], cols)]
			},
			costs: {
				akce: plan.akce,
				links: plan.links[1]
			}
		};
	}

//#endregion
//#region src/google/sheetsRest.ts
/** Values of one range as text, row by row (the Apps Script "Plán do appky" reads them the same way). */
	const grid = (values) => Array.isArray(values) ? values.map((r) => Array.isArray(r) ? r.map((c) => c == null ? "" : String(c)) : []) : [];
	/** Fields of spreadsheets.get for the tab numbers. */
	const SHEET_ID_FIELDS = "sheets.properties.sheetId,sheets.properties.title";
	/** Tab titles and their numbers from spreadsheets.get. */
	function sheetIdsOf(body) {
		var _sheets;
		const sheets = (_sheets = body === null || body === void 0 ? void 0 : body.sheets) !== null && _sheets !== void 0 ? _sheets : [];
		return Object.fromEntries(sheets.flatMap(({ properties: p }) => (p === null || p === void 0 ? void 0 : p.title) != null && p.sheetId != null ? [[p.title, p.sheetId]] : []));
	}
	/** Fields of spreadsheets.get for the addresses behind texts. */
	const HYPERLINK_FIELDS = "sheets.properties.title,sheets.data.rowData.values.hyperlink";
	/** The address behind each cell of the ranges asked, from spreadsheets.get; null where a cell has none. */
	function hyperlinksOf(ranges, body) {
		var _sheets2;
		const sheets = (_sheets2 = body === null || body === void 0 ? void 0 : body.sheets) !== null && _sheets2 !== void 0 ? _sheets2 : [];
		const byTitle = new Map(sheets.map((s) => {
			var _s$properties$title, _s$properties;
			return [(_s$properties$title = (_s$properties = s.properties) === null || _s$properties === void 0 ? void 0 : _s$properties.title) !== null && _s$properties$title !== void 0 ? _s$properties$title : "", s];
		}));
		return ranges.map((r) => {
			var _byTitle$get$data$0$r, _byTitle$get;
			return ((_byTitle$get$data$0$r = (_byTitle$get = byTitle.get(rangeTab(r))) === null || _byTitle$get === void 0 || (_byTitle$get = _byTitle$get.data) === null || _byTitle$get === void 0 || (_byTitle$get = _byTitle$get[0]) === null || _byTitle$get === void 0 ? void 0 : _byTitle$get.rowData) !== null && _byTitle$get$data$0$r !== void 0 ? _byTitle$get$data$0$r : []).map((row) => {
				var _row$values;
				return ((_row$values = row.values) !== null && _row$values !== void 0 ? _row$values : []).map((v) => {
					var _v$hyperlink;
					return (_v$hyperlink = v.hyperlink) !== null && _v$hyperlink !== void 0 ? _v$hyperlink : null;
				});
			});
		});
	}
	/** The tab of an A1 range: `'Akce'!A1:AZ` → Akce. */
	const rangeTab = (range) => {
		const quoted = /^'((?:[^']|'')+)'!/.exec(range);
		return quoted ? quoted[1].replace(/''/g, "'") : range.split("!")[0];
	};

//#endregion
//#region scripts/apps-script/plan-do-appky/core.ts
/**
	* What the Apps Script "Plán do appky" does with the spreadsheet, without Apps Script itself, so it can be tested.
	* It reads exactly what the app reads (src/data/planSheet.ts → loadPlan) and tidies the sheet the same way: rows
	* without an ID get one, link cells with a whole address get the column's name with the address behind it.
	* The app's own versions are async (browser); these are the same steps one after another (Apps Script).
	*/
	/** The plan as the app would read it. Without the addresses behind short texts the plan still goes, like in the app. */
	function readPlan(api) {
		const [publikace = [], akce = [], seznamy = []] = api.batchGet(PLAN_RANGES);
		let links = [null, null];
		try {
			var _got$, _got$2;
			const got = api.hyperlinks(LINK_RANGES);
			links = [(_got$ = got[0]) !== null && _got$ !== void 0 ? _got$ : null, (_got$2 = got[1]) !== null && _got$2 !== void 0 ? _got$2 : null];
		} catch {}
		return {
			publikace,
			akce,
			seznamy,
			links,
			gids: api.sheetIds()
		};
	}
	/** Same as `writeIds` in the app: each row is checked again right before it gets its ID. */
	function writeIds(api, data, headers) {
		let written = 0;
		for (const tab of [TABS.akce, TABS.publikace]) {
			const fills = data.fills.filter((f) => f.tab === tab);
			const ranges = fills.length ? idCheckRanges(tab, headers[tab]) : null;
			if (!ranges) continue;
			const [ids, names] = api.batchGet(ranges);
			const write = idWrites(tab, headers[tab], ids, names, fills);
			if (!write) continue;
			api.update(write.range, write.values);
			written += write.values.filter(([v]) => v !== null).length;
		}
		return written;
	}
	/** Same as `shortenLinks` in the app: only cells that still hold the same address change. */
	function shortenLinks(api, grids, gids) {
		const requests = [];
		for (const tab of [TABS.akce, TABS.publikace]) {
			const gid = gids[tab];
			const long = gid == null ? [] : longLinks(tab, grids[tab]);
			if (!long.length) continue;
			const cols = uniq(long.map((l) => l.col));
			const columns = api.batchGet(cols.map((c) => columnRange(tab, c)));
			requests.push(...stillLong(long, cols, columns).map((l) => shortLinkRequest(gid, l)));
		}
		if (requests.length) api.batchUpdate(requests);
		return requests.length;
	}
	/** IDs written and links shortened in the spreadsheet. */
	function tidy(api, plan) {
		var _publikace$, _akce$;
		const publikace = withLinks(plan.publikace, plan.links[0]), akce = withLinks(plan.akce, plan.links[1]);
		return writeIds(api, parsePlan({
			publikace,
			akce,
			seznamy: plan.seznamy
		}), {
			Publikace: (_publikace$ = publikace[0]) !== null && _publikace$ !== void 0 ? _publikace$ : [],
			Akce: (_akce$ = akce[0]) !== null && _akce$ !== void 0 ? _akce$ : []
		}) + shortenLinks(api, {
			Publikace: plan.publikace,
			Akce: plan.akce
		}, plan.gids);
	}
	/** Reads the plan, tidies the sheet and, if anything changed there, reads it again. */
	function collect(api) {
		const first = readPlan(api);
		const tidied = tidy(api, first);
		return {
			plan: tidied ? readPlan(api) : first,
			tidied
		};
	}
	/** Rows with something in them (the header row not counted), for the script's log: counts only, never names. */
	const rowCount = (grid) => grid.slice(1).filter((r) => r.some((c) => c.trim())).length;

//#endregion
//#region scripts/apps-script/plan-do-appky/main.ts
/**
	* Apps Script "Plán do appky": sends the plan from the Google Sheet "Publikační plán" to the app's Firestore after
	* every change in the sheet (and at least every 5 minutes), so the app shows it without asking Google for the
	* Sheets permission. Runs under the account of the person who set it up; that account needs to edit the sheet and
	* to write to Firestore of the Firebase project. Setup: publikacni-plan/README.md, "Plán do appky bez připojování".
	*
	* This file is built into ../plan-do-appky.gs (npm run build:apps-script); paste that file into Apps Script.
	* Logs give counts only, never names or contents of the plan.
	*/
	const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(PLAN_SHEET_ID)}`;
	const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/`;
	/** The document must stay under Firestore's 1 MiB; the packed plan is a small part of that. */
	const MAX_PACKED = 9e5;
	const HASH = "plan-hash";
	const DIRTY = "plan-dirty";
	const HANDLERS = ["poZmene", "kontrola"];
	const version = () => typeof VERZE_SKRIPTU === "string" ? VERZE_SKRIPTU : "dev";
	/** A sentence about what to do, for an answer of Google that is not a success. */
	function problem(code, body, where) {
		let text = "";
		try {
			var _error$message, _error;
			text = String((_error$message = (_error = JSON.parse(body).error) === null || _error === void 0 ? void 0 : _error.message) !== null && _error$message !== void 0 ? _error$message : "");
		} catch {
			text = body;
		}
		text = text.slice(0, 200);
		if (code === 401) return "Google odmítl přihlášení skriptu. Spusťte funkci „odeslat“ ručně a povolte přístup.";
		if (code === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(text)) return `V projektu ${FIREBASE_PROJECT} v Google Cloud není zapnuté rozhraní ${where === "sheets" ? "Google Sheets API" : "Cloud Firestore API"}. (${text})`;
		if (code === 403 && /serviceusage|USER_PROJECT_DENIED|use project/i.test(text)) return `Váš účet nesmí používat projekt ${FIREBASE_PROJECT}. V Google Cloud Console → IAM přidejte svému účtu roli „Service Usage Consumer“ a „Cloud Datastore User“. (${text})`;
		if (code === 403 && where === "firestore") return `Váš účet nesmí zapisovat do Firestore projektu ${FIREBASE_PROJECT}. V Google Cloud Console → IAM přidejte svému účtu roli „Cloud Datastore User“. (${text})`;
		if (code === 403) return `Váš účet nemá přístup k tabulce „Publikační plán“ s právem úprav. (${text})`;
		if (code === 404) return where === "sheets" ? "Tabulka „Publikační plán“ nebo její list nebyly nalezeny." : `Firestore v projektu ${FIREBASE_PROJECT} nebyl nalezen. (${text})`;
		if (code === 429 || code >= 500) return `Google teď neodpovídá (${code}), skript to zkusí znovu při další změně nebo do 5 minut.`;
		return `Google požadavek odmítl (${code}). ${text}`;
	}
	function call(url, method = "get", payload) {
		const res = UrlFetchApp.fetch(url, {
			method,
			...payload === void 0 ? {} : {
				contentType: "application/json",
				payload: JSON.stringify(payload)
			},
			headers: {
				Authorization: `Bearer ${ScriptApp.getOAuthToken()}`,
				"X-Goog-User-Project": FIREBASE_PROJECT
			},
			muteHttpExceptions: true
		});
		const code = res.getResponseCode(), text = res.getContentText();
		if (code >= 200 && code < 300) return {
			code,
			body: text ? JSON.parse(text) : {}
		};
		return {
			code,
			body: text
		};
	}
	function ok(r, where) {
		if (r.code >= 200 && r.code < 300) return r.body;
		throw new Error(problem(r.code, String(r.body), where));
	}
	const query = (ranges) => ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join("&");
	/** The same Sheets calls the app makes (src/google/sheetsRest.ts), one after another. */
	const sheets = {
		batchGet(ranges) {
			if (!ranges.length) return [];
			const body = ok(call(`${SHEETS}/values:batchGet?${query(ranges)}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`), "sheets");
			return ranges.map((_, i) => {
				var _body$valueRanges;
				return grid((_body$valueRanges = body.valueRanges) === null || _body$valueRanges === void 0 || (_body$valueRanges = _body$valueRanges[i]) === null || _body$valueRanges === void 0 ? void 0 : _body$valueRanges.values);
			});
		},
		hyperlinks(ranges) {
			if (!ranges.length) return [];
			return hyperlinksOf(ranges, ok(call(`${SHEETS}?${query(ranges)}&fields=${encodeURIComponent(HYPERLINK_FIELDS)}`), "sheets"));
		},
		sheetIds() {
			return sheetIdsOf(ok(call(`${SHEETS}?fields=${encodeURIComponent(SHEET_ID_FIELDS)}`), "sheets"));
		},
		update(range, values) {
			ok(call(`${SHEETS}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, "put", {
				range,
				majorDimension: "ROWS",
				values
			}), "sheets");
		},
		batchUpdate(requests) {
			if (requests.length) ok(call(`${SHEETS}:batchUpdate`, "post", { requests }), "sheets");
		}
	};
	/** UTF-8, gzip, base64: the app unpacks it with the browser's DecompressionStream (src/data/planRelay.ts). */
	function pack(json) {
		return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob("").setDataFromString(json, "UTF-8")).getBytes());
	}
	const digest = (json) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, json, Utilities.Charset.UTF_8));
	/**
	* Writes fields of a document. With `mustExist` only into an existing document: false if there is none (someone
	* deleted it), so the caller writes the whole plan instead of a document with a time and nothing else.
	*/
	function save(path, fields, mustExist) {
		const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join("&");
		const r = call(`${FIRESTORE}${path}?${mask}${mustExist ? "&currentDocument.exists=true" : ""}`, "patch", { fields });
		if (mustExist && (r.code === 404 || r.code === 400 && /FAILED_PRECONDITION|not found/i.test(String(r.body)))) return false;
		ok(r, "firestore");
		return true;
	}
	/**
	* Reads the plan, tidies the sheet and sends the plan to the app: the plan without money for the team, the Akce tab
	* with money for the finance list (written first, so the plan never points to costs that are not there yet).
	* An unchanged plan only marks the time of the check.
	*/
	function publish(force) {
		const { plan, tidied } = collect(sheets);
		const { open, costs } = splitCosts(plan);
		const json = JSON.stringify({
			format: 1,
			...open
		}), moneyJson = JSON.stringify({
			format: 1,
			...costs
		});
		const hash = digest(json + moneyJson);
		const props = PropertiesService.getScriptProperties();
		const now = { timestampValue: (/* @__PURE__ */ new Date()).toISOString() };
		if (!force && props.getProperty(HASH) === hash && save("plan_sheet/current", { checkedAt: now }, true)) return {
			changed: false,
			tidied,
			plan
		};
		const data = pack(json), money = pack(moneyJson);
		if (Math.max(data.length, money.length) > MAX_PACKED) throw new Error("Plán je pro jeden dokument ve Firestore moc velký. Je potřeba upravit skript (rozdělit plán do víc dokumentů).");
		const doc = (packed) => ({
			format: { integerValue: String(1) },
			data: { stringValue: packed },
			hash: { stringValue: hash },
			version: { stringValue: version() },
			changedAt: now,
			checkedAt: now
		});
		save(RELAY_COSTS_PATH, doc(money), false);
		save(RELAY_PATH, doc(data), false);
		props.setProperty(HASH, hash);
		return {
			changed: true,
			tidied,
			plan
		};
	}
	/**
	* One run at a time. A change that comes while another run works only leaves a mark; the running one then reads the
	* sheet once more, so the last change always gets to the app.
	*/
	function run() {
		const cache = CacheService.getScriptCache();
		cache.put(DIRTY, "1", 600);
		const lock = LockService.getScriptLock();
		if (!lock.tryLock(5e3)) return;
		try {
			for (let i = 0; i < 5 && cache.get(DIRTY); i++) {
				cache.remove(DIRTY);
				publish(false);
			}
		} finally {
			lock.releaseLock();
		}
	}
	function removeTriggers() {
		const mine = ScriptApp.getProjectTriggers().filter((t) => HANDLERS.includes(t.getHandlerFunction()));
		mine.forEach((t) => ScriptApp.deleteTrigger(t));
		return mine.length;
	}
	/** Pošle plán do appky hned a vypíše, co poslal (jen počty). Spusťte ručně, poprvé i kvůli povolení přístupu. */
	function odeslat() {
		const r = publish(true);
		const tidied = r.tidied ? ` Úpravy v tabulce (doplněná ID a zkrácené odkazy): ${r.tidied}.` : "";
		console.log(`Hotovo, plán je v appce. Počet řádků: Publikace ${rowCount(r.plan.publikace)}, Akce ${rowCount(r.plan.akce)}.${tidied} Verze skriptu ${version()}.`);
	}
	/** Nastaví časovače: po každé změně v tabulce a každých 5 minut. Spouští se jednou (znovu nevadí). */
	function nastavit() {
		removeTriggers();
		ScriptApp.newTrigger("poZmene").forSpreadsheet(PLAN_SHEET_ID).onChange().create();
		ScriptApp.newTrigger("kontrola").timeBased().everyMinutes(5).create();
		odeslat();
		console.log("Časovače jsou nastavené: plán se pošle po každé změně v tabulce a nejpozději každých 5 minut.");
	}
	/** Smaže časovače. Appka pak po 20 minutách zase čte tabulku sama (s připojením Tabulek). */
	function zastavit() {
		const n = removeTriggers();
		console.log(`Smazané časovače: ${n}. Appka za 20 minut přepne na čtení tabulky s připojením Tabulek.`);
	}
	/** Časovač „po změně v tabulce“. */
	function poZmene() {
		run();
	}
	/** Časovač „každých 5 minut“: pošle změny, které by jinak nedošly, a dá appce vědět, že skript běží. */
	function kontrola() {
		run();
	}

//#endregion
exports.kontrola = kontrola;
exports.nastavit = nastavit;
exports.odeslat = odeslat;
exports.poZmene = poZmene;
exports.problem = problem;
exports.zastavit = zastavit;
return exports;
})({});
