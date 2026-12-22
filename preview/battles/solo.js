  // ===== Solo Battles (Dec 22, 2026): the in-game battles against the AI, with decks for their missions.
  // Data: battles.json v2 {sets: [{set, name, need, levels: [{id, name, battles: [{..., band, type, missions, opp, decks: [{id, k, covers}]}]}]}], decks}.
  // The game keeps each mission when it is met, one battle at a time, so a battle has several decks: k = "all" (one deck for most
  // missions), "type" and "win" (faster decks for fewer missions: real tournament lists, deck.src). deck.tested = date of our own win, or null.
  // The missions a player ticks stay in this browser (pmq-btl).
  let SB = null, sbP = null, sbSet = 0, sbLv = 0, sbOpen = -1, sbDk = 0;
  const SBM = (b, S) => ({ type: `${cap(b.type)} Pok\u00e9mon only`, ex: "No Pok\u00e9mon ex", stadium: "No Stadium", set: `${S.need}+ ${S.set.toUpperCase()} cards`, points: "Opponent gets 0 points" });
  const SBK = (b, k) => ({ all: "All-in-one", type: `${cap(b.type)} only`, win: "Strong matchup" })[k];
  const SB_OK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.4 3 3L12.5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  let sbDone = {}; try { sbDone = JSON.parse(localStorage.getItem("pmq-btl")) || {}; } catch (err) {}
  const sbGot = (b) => b.missions.filter((m) => (sbDone[b.id] || []).includes(m));
  const sbSub = (b) => { const n = sbGot(b).length, N = b.missions.length; return `<span class="asw"><b>${n === N ? "All" : n} of ${N}</b> missions done</span>`.replace("All of", "All"); };
  const sbGet = () => sbP || (sbP = fetch("battles.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => {
    j.by = new Map(j.decks.map((d) => [d.id, { ...d, qr: packCode(d.code), nv: 1, lb: 1, deckName: d.name, cards: d.cards.map(([id, n, c]) => ({ id, n, c })), evt: "Solo Battle deck", ev: "Solo Battles" }])); SB = j; sbBan(); return j; })
    .catch((e) => { sbP = null; throw e; }));
  function sbBan() { // the Solo Battles tab: on for as long as battles.json holds the battles of a set (its text comes from the file)
    if (!SB) { if (!sbP) sbGet().catch(() => {}); return; }
    const bn = $("sbBan"), S = SB.sets[0];
    bn.innerHTML = `<span>Solo</span><b>${esc(S.set.toUpperCase())}</b>`; bn.setAttribute("aria-label", `Solo Battles, ${S.name}`);
    lbBanShow();
  }
  const sbLoad = () => { if (SB) { renderSB(); return; } $("btl").innerHTML = skRows(6, 1);
    sbGet().then(() => { if (curTab === "battles") renderSB(); }).catch(() => { $("btl").innerHTML = '<div class="empty">Could not load the battles. Reload the page to try again.</div>'; }); };
  const sbCur = () => { const S = SB.sets[sbSet], L = S.levels[sbLv] || S.levels[0]; return { S, L, B: L.battles }; };
  function renderSB() {
    const { S, L, B } = sbCur(), seg = (arr, cur, k, lab) => arr.length > 1 ? `<div class="btseg" role="group">${arr.map((x, i) => `<button type="button" data-${k}="${i}" aria-pressed="${i === cur}">${esc(lab(x))}</button>`).join("")}</div>` : "";
    sbOpen = -1;
    $("btl").innerHTML = seg(SB.sets, sbSet, "sbs", (x) => x.set.toUpperCase()) + seg(S.levels, sbLv, "sbl", (x) => x.name) +
      `<div class="btl-h"><h2>${S.set.toUpperCase()} ${esc(L.name)} battles</h2><p>You can do the missions one at a time. Pick a deck, win, then tick what you cleared.</p></div>` +
      B.map((b, k) => `<section class="acc btp" id="sbr-${k}" style="${bandStyle({ energy: [b.band] })}">
        <button class="arow" type="button" data-bk="${k}" aria-expanded="false" aria-controls="sbp-${k}"><i class="bslant" aria-hidden="true"></i>
          <span class="icons one"><img class="tcard m" src="c/${b.art}.webp" style="--src: url(c/${b.art}.webp)" alt="" width="56" height="78" loading="lazy" decoding="async"></span>
          <span class="atext"><span class="aname" style="--nlen: ${Math.max(8, b.name.length)}">${esc(b.name)}</span><span class="asub btl-sub">${sbSub(b)}</span></span>
        </button>
        <div class="apanel" id="sbp-${k}" hidden></div>
      </section>`).join("") +
      `<p class="lbnote btl-ft">Opponent decks and missions: <a href="https://gamewith.jp/pokemon-tcg-pocket/466359" target="_blank" rel="noopener">GameWith</a>. Tournament lists: Limitless. The all-in-one decks are our own.</p>`;
  }
  function sbClose() { if (sbOpen < 0) return; const sec = $("sbr-" + sbOpen); sbOpen = -1; if (!sec) return;
    sec.querySelector(".arow").setAttribute("aria-expanded", "false"); const p = sec.querySelector(".apanel"); p.hidden = true; p.innerHTML = ""; }
  function sbDraw() { // the open battle: deck strip, the picked deck (cards, QR, missions), the opponent's deck
    const { S, B } = sbCur(), b = B[sbOpen], M = SBM(b, S), got = sbGot(b), o = b.decks[sbDk], d = SB.by.get(o.id), p = $("sbp-" + sbOpen), opn = !!p.querySelector(".btl-opp[open]");
    p.innerHTML = `<div class="btl-dks" role="group" aria-label="Decks for this battle">${b.decks.map((x, i) => { const e = SB.by.get(x.id), left = x.covers.filter((m) => !got.includes(m)).length, n = x.covers.length;
        return `<button type="button" data-bd="${i}" aria-pressed="${i === sbDk}"${left ? "" : ' class="dn"'}><span class="btl-th">${e.art.map((a) => `<img src="c/${a}.webp" alt="" width="150" height="209">`).join("")}</span><b>${SBK(b, x.k)}</b><small>${left ? `${n} mission${n > 1 ? "s" : ""}` : "Done"}</small></button>`; }).join("")}</div>
      <div class="dk2"><div class="dkl"><div class="vwrap"><div class="vars"><div class="slide" data-k="0">${slideBody(d, d, -1)}</div></div></div></div></div>
      <div class="btl-src"><b>${esc(d.name)}</b><span>${d.src ? `${ordN(d.src.place)} of ${d.src.players} \u00b7 ${esc(d.src.event)}` : d.tested ? "Our deck, tested" : "Our deck, not tested yet"}</span>${o.k === "win" ? `<em>${esc(b.name)} is weak to ${cap(d.energy[0])}. Best chance for 0 points, but not guaranteed.</em>` : ""}</div>
      <details class="btl-opp"${opn ? " open" : ""}><summary>Opponent\u2019s deck<span>First win: ${esc(b.reward)}</span></summary><div class="btl-g">${b.opp.map(([id, n, c]) => `<span class="btl-c"><img class="tcard m" data-n="${esc(n)}" src="c/${id}.webp" alt="${c} ${esc(n)}" width="150" height="209" loading="lazy"><i aria-hidden="true">\u00d7${c}</i></span>`).join("")}</div></details>
      <button class="btl-x" type="button">Close <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    const inf = p.querySelector(".slide .info");
    if (inf) { inf.classList.add("btl-inf"); inf.innerHTML = b.missions.map((m) => { const on = got.includes(m), c = o.covers.includes(m);
      return `<button type="button" role="checkbox" aria-checked="${on}" data-bm="${m}" class="${c ? "" : "no"}"><i>${SB_OK}</i><span>${M[m]}</span></button>`; }).join(""); }
  }
  function sbOpenK(k) {
    sbClose(); const { B } = sbCur(), b = B[k], sec = $("sbr-" + k), got = sbGot(b); sbOpen = k; track("sb-open");
    const lf = b.decks.map((x) => x.covers.filter((m) => !got.includes(m)).length); sbDk = got.length ? Math.max(0, lf.indexOf(Math.max(...lf))) : 0; // later: the deck that covers most of what is left
    sec.querySelector(".arow").setAttribute("aria-expanded", "true"); sec.querySelector(".apanel").hidden = false; sbDraw();
    const tbh = TBS ? $("tbar").offsetHeight || 0 : 0, r = sec.getBoundingClientRect().top;
    if (r < tbh || r > innerHeight * 0.4) scrollTo({ top: r + scrollY - tbh - 8, behavior: reduced ? "auto" : "smooth" });
  }
  $("btl").addEventListener("click", (e) => {
    const s = e.target.closest("[data-sbs], [data-sbl]"); if (s) { if (s.dataset.sbs) { sbSet = +s.dataset.sbs; sbLv = 0; } else sbLv = +s.dataset.sbl; renderSB(); return; }
    const dk = e.target.closest("[data-bd]"); if (dk) { sbDk = +dk.dataset.bd; track("sb-deck"); sbDraw(); $("sbp-" + sbOpen).querySelector(`[data-bd="${sbDk}"]`).focus({ preventScroll: true }); return; }
    const ms = e.target.closest("[data-bm]"); if (ms) { const b = sbCur().B[sbOpen], m = ms.dataset.bm, L = new Set(sbDone[b.id] || []); L.has(m) ? L.delete(m) : L.add(m); sbDone[b.id] = [...L];
      try { localStorage.setItem("pmq-btl", JSON.stringify(sbDone)); } catch (err) {} track("sb-mission"); sbDraw(); $("sbr-" + sbOpen).querySelector(".btl-sub").innerHTML = sbSub(b); $("sbp-" + sbOpen).querySelector(`[data-bm="${m}"]`).focus({ preventScroll: true }); return; }
    if (e.target.closest(".btl-x")) { const sec = $("sbr-" + sbOpen); sbClose(); sec.scrollIntoView({ block: "nearest" }); return; }
    const oi = e.target.closest(".btl-c > img"); if (oi) { cardClick(oi); return; }
    const ci = e.target.closest(".cards > img"); if (ci) { const ims = [...ci.parentElement.querySelectorAll(":scope > img")], row = Math.floor(ims.indexOf(ci) / 5);
      if (ims.length >= 10) fxPopShow(ci, [1, 2, 3, 0][row] ?? 0, row === 3); else cardClick(ci); return; }
    const qb = e.target.closest(".qr[data-i]"); if (qb) { openQRSheet(qb, SB.by.get(sbCur().B[sbOpen].decks[sbDk].id), 0); return; }
    const row = e.target.closest(".arow[data-bk]"); if (row) { if (sbOpen === +row.dataset.bk) sbClose(); else sbOpenK(+row.dataset.bk); }
  });
