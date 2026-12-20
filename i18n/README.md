# Site texts in other languages (Nov 23, 2026)

The page is English (`site/index.html`, made in the artifact). This folder makes a German and a Japanese copy of it at
build time. Nothing changes in the live page, and a built page has no translation code: the texts are in it.

## Files
- `lib.mjs`: finds the texts and puts translations back. A **text** is a piece between layout tags, from HTML (blocks
  and `aria-label`, `title`, `alt`, `placeholder`) or from JS strings and templates. In a text, `{0}` `{1}` = a `${...}`
  of the code and `{t0}` `{t1}` = an inline tag (`<b>`, `<a>`). Id = SHA-1 of the English text (10 hex).
- `config.json`: `skipVars` (consts that are data, e.g. `LB`), `skipScripts` (libraries), `skipText`, `forceText`.
- `en.json`: the catalog (made by `extract.mjs`; the build also puts it on the site: `/i18n/en.json`).
- `de.json`, `ja.json`: `{id: [English, translation]}`; optional 3rd part `{"<code just before the text>": translation}`
  for one English text with two meanings ("Share": the button vs the meta share).
- `<lang>.code.json` (now `ja.code.json`, `es.code.json`, `pt.code.json`, `de.code.json`, `fr.code.json`, `it.code.json`): **code changes** for one language, where a text change is not enough:
  ordinals (`3rd` -> `3位`), word order (`<event>で優勝`), dates (`ja-JP`, `11/14`, `11月9日〜14日`), the Limited
  Battle name. `{"patches": [{"note", "find", "replace", "all"?}]}`; `find` = exact code of the page, applied before the
  texts. A `find` that is not in the page is not used: the build prints it and the report lists it (`codeMiss`). The
  Limited Battle name patch must change when `LB` changes.
- `groups.json`, `groups.py`: the group of each text and code change (see Groups below).
- `build.mjs`: page + language -> translated page and a report (`/i18n/report.<lang>.json` on the site: missing, bad,
  old). `pseudo.mjs`: the safety check (every text as ⟦text⟧).

## Sections in English only

A language can skip a section for now. `EN_ONLY` in `preview/i18n_patch.py` lists them per language
(`new` = What's new, `limited` = Limited Battle); the page shows a short note at the top of each (`EN_ONLY_T`).

- `es`: What's new is in English. Limited Battle: the fixed parts are translated, the deck notes stay English (like ja; Nov 24).
- `de`: What's new is in English.
- `pt`: What's new is in English. Limited Battle: the fixed parts are translated, the deck notes stay English (like ja).
- `fr`: What's new is in English. Limited Battle: the fixed parts are translated, the deck notes stay English (like es).
- `it`: What's new is in English. Limited Battle: the fixed parts are translated, the deck notes stay English (like fr).
- `ja`: What's new is in English (owner, Nov 29): `EN_ONLY` `new`, `enOnly` `nwl`. The ja What's new texts, image `alt` rules
  and heading-date rule were removed. `ko`, `zh`: What's new is in English too.

`enOnly` in `config.json` (Nov 24): the ids of static HTML sections that `build.mjs` leaves in English per language
(`nwl` = the What's new list). Without it, What's new headlines that are also texts elsewhere ("Breakout decks", the
New / Improved tags) were translated and the section was half English, half translated. Text made by the page script
(Limited Battle) cannot be skipped this way.

Spanish (es, Nov 23): live as beta at `/es/` (noindex, like `/ja/`; `I18N_LIVE: "ja es"` in site.yml, `LIVE_L` in
`preview/i18n_patch.py`), with the Beta tag in the language menu. Terms: baraja, lista, jugadores top,
uso, % de victorias, torneo, sobre, expansión. Name fixes: `preview/i18n/names.fix.json` (es).

Spanish rules (agreed with the owner, Nov 23, 2026; the game has Spain Spanish only, so es-ES):
- Numbers: decimal comma and a no-break space before %: 12,0 % (code: `fx(v, d)`, `pn(v)` and `pct()` in
  `es.code.json`). Change only what is inside a `${…}`: the English text around it must stay the same, or its id
  changes and the text shows in English.
- Ranks: 1.º (1.º de 35, El puesto pasó de 5.º a 3.º); places in events 3.º de 110.
- Dates: 14 nov in text, 14/11 in small cells and charts; the year only when not this year; times 9:05 (24 h);
  relative: hace 5 min, hace 3 h, hoy, ayer.
- Plurals: the code adds "es" after "jugador" (patches "plural: …", kept last); translations use `jugador{n}`.
  Event wins: torneos ganados (victorias = match wins). Labels after a number: "de uso", "de victorias".
- "lista" = a deck list; the deck ranking = "ranking". Score = Balance. Buttons with a count: Ver todo (8).

Brazilian Portuguese (pt, Nov 23): live as beta at `/pt/` since Nov 24 (noindex, like `/ja/` and `/es/`; `I18N_LIVE`, `LIVE_L`). Made from the reviewed Spanish: the same
552 texts and the same 164 code changes (`pt.code.json`), in Portuguese. `<html lang="pt-BR">`; names from the
database key `pt-br` (`pipeline/i18n_names.mjs`, SRC). Terms (the game's own: Baralhos de Aluguel, Pacotes de Booster):
baralho, lista, jogadores top, uso, % de vitórias, torneio, pacote, coleção, cartas fixas / flexíveis, campanha (Score
and a record 10-2-0; "com saldo positivo" = a winning record), posição (rank), lugar (place in an event). Numbers: 12,0% (decimal comma, no space before %); ranks 1º, 3º de 110;
dates 14/11 in small cells; relative há 5 min, hoje, ontem. Plurals: jogador + "es" (the same code patches as es).
Checked with the owner (Nov 24): the game menu path (Meus baralhos → + → Escanear código → Escanear imagem salva),
energy names (Planta, Fogo, Água, Raios, Psíquico, Luta, Escuridão, Metal, Incolor, Dragão), A3b = Bosque dos Eevee
(names.fix.json; the database has the A3 name there).
Review (Nov 24): "Share" alone = the meta share (Uso; the share button has its own code patch); "this week" = nesta
semana (it follows a noun or a verb: "Resultados nesta semana", "top 32 vs. o meta nesta semana"); event stats "Acima /
Abaixo do esperado"; "Série A · as coleções anteriores"; "3º maior de 12 torneios"; numbers ▲1,9 and ±2,8 (fx);
relative times always "há …" (also the Limited Battle "Atualizado em …"). Pokémon names stay as in English (the game).

Intro text (Nov 24): `pipeline/intro_i18n.mjs` writes the language page's intro (`<p class="seoi">`, shown while the
page loads and read by search engines) in its language from data.json; `preview/build.sh` passes `--lang <xx> --data site`
to `page.mjs`. A new language needs one sentence there.

## Images
- Card images: per language (`site/i18n/<lang>/c|z/`, `images_i18n.py sync`), English file when one is missing.
- Booster pack art and icons (Nov 24): the English images (`p/`) on every language page. The logo-free art from the
  game files (`images_i18n.py packs`, `i18n/p/`) was not sharp and had other dimensions, so it is not made or used.

## Rules for a translation
- Keep every `{n}` once and every `{tn}` (order may change). `{n!}` = the code still runs but shows nothing (an English
  plural `s` in Japanese). A translation that breaks this is not used (the report lists it) and the English stays.
- No translation = the English stays exactly as it is. Leave code-like entries (class names, keys) untranslated.
- Japanese words: as GameWith / Game8 use them: 最強デッキ (headings, tab, titles: the search term of Game8 /
  GameWith / Altema), 環境 for "the meta" in sentences (環境カード, 現在の環境), デッキレシピ / レシピ (a deck list), 使用率, 勝率,
  優勝 / N位 / ベスト8, 参加 N名, 限定バトル, マイデッキ → 新規作成 → コードを読み取る → 保存した画像から読み取る.
- Japanese style (as GameWith / Game8): sentences in help, FAQ and messages in です/ます; labels, chips and pills end
  on a noun (実績なし, 大きな変動なし), no 。; short notes and the Limited Battle deck notes in the plain form
  (〜に強い。〜が低め。), like the bullets of those sites.
- Japanese: the spaces next to a translation that starts / ends with Japanese are dropped.
- Words of the game: as in the game (Energie / エネルギー, Booster-Pack / パック, Erweiterung / 拡張パック); card,
  deck, set and pack names come from `preview/i18n/names.<lang>.json`, not from here.

## Limited Battle: English only (Nov 23, 2026)
- The content of each Limited Battle stays English in every language: the deck notes and their labels ("Why it's good",
  "Tip" …), the event name (`LB.name`) and the card pool ("Only cards from …", "Dual Fusion, Promo-C Vol. 1 …").
  They change with each event, so do not add text entries or code patches for them.
- The parts that do not change with an event stay translated: the banner, "Limited-time event", the days left, the
  filter and the deck panel, and the page's fixed sentences ("Hand-picked decks, not tournament data …").
- `ja.code.json` / `de.code.json` add one line on the page: "デッキのメモは英語のみです。" / "Die Deck-Notizen gibt es nur
  auf Englisch." (find: `<p class="lbnote"><b class="lbup">`).

## Attributes the extractor does not find (Nov 23, 2026)
- `aria-label`, `title` and `alt` inside JS templates, and the `alt` of the What's new images, are not in the catalog.
  In Japanese they are code patches in `ja.code.json` (notes "label: …", "alt: …"). What's new is English only
  (Nov 29), so its image `alt` texts need no patch. To find English that is left:
  build the page, then look for attributes with Latin words and no Japanese.

## Deck Builder game words (R96, Dec 11, 2026)

The Build tab uses the game's card words. Same words in every place (filters, details panel, warnings):

| | de | es | fr | it | pt | ja | ko | zh |
|---|---|---|---|---|---|---|---|---|
| Basic / Stage 1 | Basis / Phase 1 | Básico / Fase 1 | De base / Niveau 1 | Base / Fase 1 | Básico / Estágio 1 | たね / 1進化 | 기본 / 1진화 | 基礎 / 1階進化 |
| Supporter | Unterstützer | Partidario | Supporter | Aiuto | Apoiador | サポート | 서포트 | 支援者 |
| Item | Item | Objeto | Objet | Strumento | Item | グッズ | 아이템 | 物品 |
| Pokémon Tool | Pokémon-Ausrüstung | Herramienta Pokémon | Outil Pokémon | Oggetto Pokémon | Ferramenta Pokémon | ポケモンのどうぐ | 포켓몬의 도구 | 寶可夢道具 |
| Stadium | Stadion | Estadio | Stade | Stadio | Estádio | スタジアム | 스타디움 | 競技場 |
| Rare Candy | Sonderbonbon | Caramelo Raro | Super Bonbon | Caramella Rara | Doce Raro | ふしぎなアメ | 이상한사탕 | 神奇糖果 |

Code rules (note "builder: …"): the QR button "N more cards" and the details kind line ("Stage 1 Pokémon") in every
language; warnings and "Same list as / N of 20 match" word order in ja, ko, zh; plurals in de, it. The texts that only
these rules replace (`needs …`, `Same list as`, `of 20 cards match`, de/it `card{0}`, it `Played in {0} deck{1}`) stay in
the catalogs as a fallback. `BD_S1` (English Stage 1 names) is in `skipVars`.

## Japanese dates, times and numbers (agreed with the owner, Nov 23, 2026)
- Dates in text and labels: 11月14日. Small cells and chart axes (result rows, Top players rows, trend axes): 11/14.
- The year only when it is not the current year: 2025年11月14日. This also goes for the pack release dates.
  (What's new is English only since Nov 29, so its headings keep the English date.)
- Times: 24-hour with no zero in front: 9:05, 11月14日 9:05; a weekday as (土): (土) 9:05.
- Ranges: 11月9日〜14日, 11月28日〜12月2日. Relative: 3時間前, 3時間前に追加.
- Ranks: N位 (never #N); "N of M": M中N (35デッキ中1位, 上位プレイヤー12人中8人).
- Counters: Nデッキ (not 個), Nパック, N枚 (cards), N名 (players), N回優勝 (event wins; N勝 = match wins).
- Number and label: the label first (使用率12.0% · 勝率52%). A button with a count: …をすべて表示（N）.
- The hourly look for new data = チェック (5分前にチェック, 次回のチェック); 更新 = the numbers changed (前回の更新);
  the Live chip = 最新 (not ライブ, which reads as a stream). 確認 only for "see / verify" (1枚ずつ確認できます).

## German (de, Nov 24, 2026): live as beta at /de/ (noindex, like /ja/, /es/, /pt/)
- Numbers: 12,0 % (DIN 5008: comma, a non-breaking space before %; `fx` / `pn` / `pct` in `de.code.json`; a text that
  follows a number has "{0} %"). Thousands: 1.789 (`de-DE`).
- Ranks: 1. (`n + "."`): "1. von 162", "Platz 3 im Meta", "wurde 7. bei …", "blieb auf Platz 3".
- Dates: 18.–23. Nov.; 14.11. in small cells; the year only when not this year; times 9:05.
- Relative times: "vor 5 Min.", "vor 3 Std.", "vor 2 Tagen", "heute", "gestern", "gerade eben".
- Plurals: the English code adds "s"; the "plural: …" patches (kept last) make it n / e / en for Karte(n), Änderung(en),
  Turnier(e) (Turnieren after "in"), Stunde(n). Spieler, Deck(s), Pack(s), Slot(s) need nothing.
- Terms: du (not Sie), Anteil (share), Siegquote (win rate; "Siege" = wins), Bilanz (Score and a record 10-2-0),
  Top-Spieler, Liste, Turnier, Erweiterung (set), Boosterpack, Kern / Flex, Änderung (swap), unter dem Cut, Breakout,
  energy types as in the German TCG (Pflanze, Feuer, Wasser, Elektro, Psycho, Kampf, Finsternis, Metall, Drache, Farblos).
  Card and Pokémon names are German (names.de.json: Glurak, Psiana).
- To check by the owner in the game: the QR import path (Meine Decks → + → Code scannen → Gespeichertes Bild scannen)
  and the German name of the Limited Battle event (now "Limitierter Kampf").

## French (fr, Nov 24, 2026): live as beta at /fr/ (noindex, like /ja/, /es/, /pt/, /de/)
Made from the reviewed Spanish: the same 556 texts (`fr.json`) and 161 of its code changes (`fr.code.json`), in French.
- Numbers: 12,0 % (a non-breaking space before %, as es / de; `fx` / `pn` / `pct`); 1 921 (`fr-FR`).
- Ranks: 1er, 2e, 3e (`oF(n)` in the numbers patch; `ord` / `ordN` give the same): "1er sur 35", "3e sur 110" (trPl),
  "le 3e plus grand sur 12 tournois". Where the code gives a bare number: "n° 3" ("est resté n° 3", "est passé du n° 5
  au n° 3"), so 1 never reads "1e".
- Dates: 14 nov. in text, 14/11 in small cells; 9–14 nov.; times 9:05; "2 déc. à 14:59" (Limited Battle end).
  Relative: il y a 5 min, il y a 3 h, aujourd’hui, hier, à l’instant.
- Plurals: the English code adds "s", which is French too (joueur/s, tournoi/s, carte/s), so no plural patches.
  The banner "1 heure restante / 3 heures restantes" has its own code patch.
- Typography: a non-breaking space before : ; ? ! and inside « » (the texts have it; code patches use \u00a0).
- Terms: vous; deck, liste, top joueur (the defined term, as "jugador top"), présence (share; "de présence"),
  % de victoires, bilan (Score and a record 8-3-0), tournoi, booster, extension, Fixes / Flex, changement (swap),
  variante (a version with swaps), sous le cut, Révélation (Breakout), En hausse / En baisse, Populaire, Pépite,
  À confirmer (Unproven), Aucun résultat top, matchups, carte de la méta, miroir; "la méta" (feminine, as most French TCG sites; was "le méta" until Nov 25). Tabs: Méta (Decks Méta on wide
  screens), Tournois, Boosters. Titles use "Pokémon TCG Pocket" (the name French players and sites search for).
- Game words: energy types Plante, Feu, Eau, Électrique, Psy, Combat, Obscurité, Métal, Incolore, Dragon; Limited
  Battle = "Combats restreints" (Pokébip), event name "Combats restreints : Fusion Double"; card and Pokémon names from
  names.fr.json (Dracaufeu, Wimessir). Set names fixed in names.fix.json (fr) from Poképédia: A3a Crise
  Interdimensionnelle, A3b La Clairière d’Évoli, A4 Sagesse entre Ciel et Mer, A4b Booster de Luxe ex, B1 Méga-Ascension.
- Layout: `html[lang="fr"] small.t1s-x` has letter-spacing −0.02em, and the Top 10 rising row has thin spaces around
  · and →, so "8e · nouveau → 3,6 %" fits 360 px (layout check: 0 problems).
- Checked with the owner (Nov 24): the QR import path is Mes decks → + → Scanner un code → Scanner une image
  sauvegardée (the sentences around it say "sauvegardez l’image", as the game); the event name "Combats restreints :
  Fusion Double" is correct.

## Italian (it, Nov 24, 2026): live as beta at /it/ (noindex, like /ja/, /es/, /pt/, /de/, /fr/)
Made from the reviewed French: the same 556 texts (`it.json`) and its 170 code changes in Italian, plus the plural patches.
- Plurals: Italian changes the last vowel (torneo/tornei), so `it.code.json` ends with patches that change the English
  plural code `word${n > 1 ? "s" : ""}` to the Italian endings of that word (`deck${n > 1 ? "i" : "o"}`). The English
  text and its id stay the same, and the Italian text writes the stem: mazz{n}, cart{n}, torne{n}, giocator{n},
  bust{n}, posizion{n}, modific{n} (modific works with the e/a of card too: modifica / modifiche). A word with no
  patch hides its placeholder ({n!}) and uses a form that fits any number (novità, slot, vittorie in dead texts).
  Check after a change: no stem followed by an "s" arm, and no English word with an Italian ending (both 0 on Nov 24).
  A new plural in the English page shows as English text until its word is in the patch list and the text is translated.
- Numbers: 12,0% (no space before %, it-IT style, as pt); 1.921 (it-IT). Ranks: 1º, "3º su 110" (trPl), "n. 3"
  where the code gives a bare number. Dates: 14 nov, 14/11 in small cells, 9–14 nov, "2 dic alle 14:59".
  Relative: 5 min fa, 3 h fa, oggi, ieri, adesso. Quotes: «…». Address: tu.
- Terms: mazzo (deck, as the game: I miei mazzi), lista, giocatore top, utilizzo (share; "di utilizzo"), % di vittorie,
  bilancio (Score), torneo, busta (pack, as the game: Buste Deluxe), espansione, Fisse / Flex, modifica (swap),
  variante, fuori dal top cut, Rivelazione, In crescita / In calo, Popolare, Chicca (Hidden gem), Da confermare,
  Nessun risultato top, matchup, mappa del meta, mirror. Tabs: Meta (Mazzi meta on wide screens), Tornei (Ultimi
  tornei), Buste. Titles use "Pokémon TCG Pocket" (the Italian game name is GCC Pokémon Pocket).
- Game words: energy types Erba, Fuoco, Acqua, Lampo, Psico, Lotta, Oscurità, Metallo, Incolore, Drago; Pokémon names
  are the English ones. Set names fixed in names.fix.json (it): A3a Crisi Ultradimensionale, A3b Il Bosco di Eevee,
  A4 La Via del Cielo e del Mare, A4b Busta Deluxe ex, B1 Mega Ascesa; Mega names without the hyphen the database
  has on 3 cards (Mega Mewtwo X-ex).
- To check by the owner in the game: the QR import path (I miei mazzi → + → Scansiona codice → Scansiona immagine
  salvata), the Limited Battle name (Lotte limitate: Fusione Duale) and the promo pack name (Promo-C vol. 1).

## Section addresses per language (Phase 2 Step 1, Nov 24, 2026): ja, es, pt, de, fr, it, ko, zh

`I18N_ROUTES: "ja"` in site.yml: the language pages listed there get their section pages next to their index.html:
`/ja/events/`, `/ja/packs/`, `/ja/limited/`, `/ja/about/` (and the same under `/preview/ja/`). Still noindex, not in
the sitemap. No deck, pack or card pages per language yet (an open deck stays `/ja/#<id>`), and no `/ja/whats-new/`
(What's new is English only).

- `pipeline/page.mjs --lang ja --lang-routes --root ja/`: routes tag `1 about`; canonical / og:url under `/ja/`; title and
  subtitle = the translated page's `RTITLES` / `RHEAD` (month in the locale of its `RMON`, as the page shows it);
  breadcrumb names from `i18n/ja.json` (Latest Events, Booster Packs, Limited Battle decks, About and FAQ); description
  and intro slot = `sectionDesc()` in `pipeline/intro_i18n.mjs` (one fixed sentence per section and language).
- `preview/build.sh`: `PMQ_HOME` (the page folder) in the head insert; `<a href="/events/">` etc. get the folder.
- `preview/head.html`: the page's History API steps get the folder (`/events/` -> `/ja/events/`).
- `preview/i18n_patch.py`: the page's "same address" check ignores the folder; the language menu keeps the section
  (`/ja/events/` <-> `/events/`; to a language with no section addresses: `#events`, `#limited` or the Packs tab).

To add a language: add it to `I18N_ROUTES` (its descriptions are already in `intro_i18n.mjs`).

## Indexing a language (Phase 2 Steps 3 + 5, Nov 24, 2026): `I18N_INDEX`

`I18N_INDEX` in site.yml (empty for now) lists the languages search engines may index. For each one:
- its live pages (not `/preview/`) lose `<meta name="robots" content="noindex, nofollow">` (build.sh `head_for`);
- hreflang on both sides (page.mjs `--alt "$I18N_INDEX" --alt-routes "$I18N_ROUTES"`): every English and indexable
  language home page lists `en`, each indexable language (`/<l>/`, `pt-BR` for pt) and `x-default` (English); the section
  pages (events, packs, limited, about) list only the languages that also have section addresses (`I18N_ROUTES`).
  Deck, pack, card and What's new pages: no hreflang (English only);
- sitemap.xml lists `/<l>/` and, with section addresses, `/<l>/events/`, `/<l>/packs/`, `/<l>/limited/` (while a
  Limited Battle is on) and `/<l>/about/`.
A language not in `I18N_INDEX` keeps noindex and is in no hreflang list. Plan: ja first, then one language at a time.

## Deck pages per language (Phase 2 Step 4, Nov 24, 2026): `I18N_DECKS`

A live language page in `I18N_DECKS` (and `I18N_ROUTES`) gets `/<l>/decks/<id>/` for the same decks as the English
pages: this week's data.json + more.json decks and the decks of `data/decks_seen.json` (read only; the English build
writes it), with the same rules (noindex after KEEP_DAYS out of the data, gone after NOINDEX_DAYS). Not the `/preview/`
copies.
- page.mjs `--lang-decks --seen data/decks_seen.json` (langDeckPages): routes tag `1 about decks`; title = the
  translated page's `RDTITLE`; heading = its `setHead(d.name + "…")`; description and intro = `deckText()` in
  `pipeline/intro_i18n.mjs` (one template set per language: rank, share, win rate, games, the most played list with card
  names from names.<lang>.json); `pmq-deck` tag with the translated deck name (the "not in this week's meta" notice).
- hreflang on every deck page (English and languages; `--alt-decks "$I18N_DECKS"`), and the language deck addresses in
  sitemap.xml (decks in the data or seen in the last KEEP_DAYS).
- head.html: links the page builds (`<a href="/decks/<id>/">`) get the folder on click; i18n_patch.py: the row share
  link uses the language folder (a deck only with deck pages), and the language menu keeps the open deck
  (`/ja/decks/<id>/` <-> `/decks/<id>/`; to a language without deck pages: `#<id>`).

Pack pages (Step 4b, Nov 24): `I18N_PACKS` the same way: `/<l>/packs/<id>/` for the packs of the English Packs view
(page.mjs `--lang-packs`, langPackPages): title = the page's `RPTITLE`, heading = its `pkName(x) + "…"`, pack name as
the page (set name from names.<lang>.json `s`, the pack's Pokémon as `trPack`), description + intro = `packText()` in
intro_i18n.mjs; hreflang (`--alt-packs "$I18N_PACKS"`) and sitemap; the menu keeps the open pack.

Card pages (Step 4c, Nov 25): `I18N_CARDS` the same way: `/<l>/cards/<id>/` for the cards of the English pages
(page.mjs `--lang-cards --cards-seen data/cards_seen.json`: cardPages with the record read only): title = the page's
`RCTITLE`, heading = its `c.n + "…"`, description + intro = `cardText()` in intro_i18n.mjs (the decks that use it with
copies and top players, the main print's pack names as the page shows them, or the promo line); hreflang
(`--alt-cards "$I18N_CARDS"`) and sitemap (cards in this week's lists); the menu keeps the open card.

Korean and Traditional Chinese (Nov 25): ko and zh in all five settings (I18N_INDEX, I18N_ROUTES, I18N_DECKS,
I18N_PACKS, I18N_CARDS), with their templates in intro_i18n.mjs (ko: Western punctuation, "덱 3개", "2장"; zh: the
full-width punctuation of ja, "3個牌組", "×2"). zh is Traditional Chinese: `zh-Hant` in hreflang and `<html lang>`.

## Groups (Nov 26, 2026): which part of the site a text belongs to
`i18n/groups.json` gives each text id a group. All languages share the ids, so one file covers all 8 catalogs. Each
code change in `<lang>.code.json` also has a `"group"`. Use the groups to review one area at a time, and to see where a
UI change hit.

| Group | What | Where it is |
|---|---|---|
| `faq` | About & FAQ page | catalog |
| `tooltips` | ⓘ popovers and info sheets (long explaining texts) | catalog |
| `shell` | header, tabs, footer, language / theme menu, live status, Add to Home Screen steps, share, QR save | catalog |
| `search` | search box, filter sheet, suggestions | catalog |
| `decks` | Meta decks: Top 10, deck rows, deck sheet, lists and swaps, badges | catalog |
| `events` | Latest events: list, event sheet, winners, results | catalog |
| `packs` | Packs to Open, the card sheet and card pages | catalog |
| `limited` | Limited Battle banner, page, rules. **Seasonal:** check at each new event | catalog + code changes |
| `messages` | loading, empty and error messages | catalog |
| `shared` | words that several areas use: periods (this week, last N days), months, "N ago" | catalog |
| `seo` | page titles and descriptions | catalog; the localized intros and descriptions are in `pipeline/intro_i18n.mjs` |
| `whatsnew` | What's new entries | English only in all 8 languages (`enOnly`, Nov 29); no catalog entries |
| `grammar` | code changes only: numbers, dates, plurals, ordinals, counters, word order | `<lang>.code.json` |
| `other` | not sorted yet: set the group by hand | — |

Not in the groups: **game names** (sets, packs, cards, Pokémon, energies, event names) come from the game data and
`preview/i18n/names.fix.json`. Copy them from the game (with a screenshot), never translate them.

- **New texts:** after a UI change, run `python3 i18n/groups.py <preview page>`. It gives a group to new texts and new
  code changes, and keeps every group that is already set (hand fixes stay). It sorts by the page function or section
  the text is in (the `ANCHOR` list), then by length (long sentences = `tooltips`) and a few word rules.
- **The build** (`build.mjs`) prints "old (English changed) by group: …" and "not used (placeholders) by group: …", and
  says when texts have no group yet. The report gives each missing, bad and old text its `group` ("new" = not in
  `groups.json` yet).

## When the live page changes
Every build extracts the texts again. New or changed English texts have new ids, so they show as missing in
`/i18n/report.<lang>.json` (and in the run summary); the page shows them in English until they are translated. To
update: take the missing texts from the report, translate them, add them to `de.json` / `ja.json`, push.

## Local check
```bash
python preview/i18n_patch.py site/index.html /tmp/src.html
node i18n/pseudo.mjs /tmp/src.html /tmp/xx.html          # then open it (see pseudo.mjs)
bash preview/build.sh /tmp/pub                           # all preview pages, like the build
```

## Layout check (long words)
Languages with long words (German, Spanish, French ...) can break buttons, chips and titles. A language page gets extra
CSS in `preview/i18n_patch.py` (scoped to `html:not([lang="en"])`): hyphenation, titles on 2 lines, labels that wrap.
To test a new language or a UI change: `node i18n/pseudo.mjs <patched page> <out> --long` makes every word 60% longer;
`tools/layout_check.mjs` lists what sticks out or is cut, compared with the English page.

## Korean (ko, Nov 24, 2026): live as beta at /ko/ (noindex; not yet in I18N_ROUTES, I18N_INDEX, I18N_DECKS)
Made from the Japanese (`ko.json`: 556 texts; `ko.code.json` from `ja.code.json`, in Korean), checked against the
owner's in-game screenshots (all 27 set names, Limited Battle name, deck code steps).
- Spacing: Korean puts spaces between words, so ko is not in `tr.cjk` (build.mjs). A number and its counter go
  together (7분 전, 325명, 대회 16개): a translation that starts with `{^}` drops the space before it (lib.mjs).
- Particles: no particle right after a variable name; use a colon form or a fixed noun (카드는).
- Times: 24 h (`hourCycle: "h23"`, ko-KR), as the game. Dates: 11월 18일, ranges 11월 18일~23일. Ranks: 1위.
- Terms: 덱, 레시피 (list), 상위 플레이어, 사용률, 승률, 대회, 팩, 확장팩, 메타 카드, 전적, TOP 8, 급부상, 검증 전,
  고정/자유, 상성, 한정 배틀 (듀얼 퓨전(C1) 한정 배틀), 교체 (swap). Series: A시리즈 (no space, as the game).
  Promo pack: PROMO-C (game name). Tabs: 메타 덱, 최근 대회, 추천 팩, 덱 빌더.
- Native review (Jaewon Choi, Dec 13, 2026; applied Dec 20): 추천 팩 (not 뽑을 만한 팩), 덱 빌더 (tool name), 덱 비우기
  (Remove all), "덱 레시피 집계 방식 (영문)" (English page link), core/flex "덱 레시피의 90% 이상에 포함" / "일부 덱
  레시피에만 포함", "미러전은 승률 계산에서 제외". Counts: label before the number (상위 성적 13회 · TOP 8 진입 9회,
  대회 기록 54건 · 최고 성적 116명 중 2위): code rules "Korean review: …" in ko.code.json.
  Keep: 홈 화면에 추가, 기본 · 1진화 · 2진화, 덱 레시피.
- Names: card and set names from the game data (names.ko.json); A3, A4a, B1a and B2 confirmed by screenshots.

## Traditional Chinese (zh, Nov 25, 2026): live as beta at /zh/ (noindex; not yet in I18N_ROUTES, I18N_INDEX, I18N_DECKS)
Made from the Japanese (`zh.json`: 556 texts; `zh.code.json` from `ja.code.json`, in Chinese, Taiwan usage), with the
owner's zh-TW screenshots (Limited Battle name 雙元融合（C1）限定對戰, 讀取條碼, 讀取已儲存的圖片, 牌組).
- CJK: zh stays in `tr.cjk` (no spaces next to Chinese text), like ja.
- Times: 24 h (`hourCycle: "h23"`, zh-TW). Dates: 11月18日, ranges 11月18日～23日. Ranks: 第1名.
- Terms: 牌組 (deck), 卡表 (list), 頂尖玩家, 使用率, 勝率, 比賽, 擴充包, 環境 / 環境牌組 / 環境卡, 戰績, 八強 (top 8),
  黑馬牌組 (Breakout), 待驗證 (Unproven), 固定 / 彈性, 對戰相性, 替換 (swap), 小眾牌組 (smaller decks).
  Tabs: 環境牌組, 最新比賽, 該抽哪個包. Promo pack: Promo-C (game data). Titles use "Pokémon TCG Pocket" (the game keeps
  its English name in Chinese).
- Names: card and set names from the game data (names.zh.json); B2 幻夢遊行 (names.fix.json, confirmed by screenshot); the deck screen is 我的牌組 (自己的卡牌 → 牌組).
