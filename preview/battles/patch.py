# The hidden test page /battles-preview/ (Dec 23, 2026; owner): Solo Battles + Limited Battle on the live page.
#   python preview/battles/patch.py <site/index.html> <out.html>     (run by preview/battles/build.sh)
# Makes the test page from the live page's source; never changes that source. A text that is not found stops it (then the
# test page is missing, the live site is not affected). When this is merged into the page: set LB_TEST to false / remove it.
import re
import sys
S=sys.argv[1]; s=open(S,encoding='utf8').read()
n=0
def rep(a,b,cnt=1):
    global s,n
    c=s.count(a)
    assert c==cnt,(c,a[:90]); s=s.replace(a,b); n+=1
# --- markup
rep('  <section class="list" id="lbl" aria-label="Limited Battle decks" hidden></section>','  <section class="list" id="btl" aria-label="Solo Battle decks" hidden></section>\n  <section class="list" id="lbl" aria-label="Limited Battle decks" hidden></section>')
rep('<a href="/limited/" data-tab="lbBan" id="fnavL">Limited Battle</a>','<a href="/battles/" data-tab="sbBan" id="fnavL">In-game battles</a>')
rep('<section class="acc evr lbban" id="lbBan" hidden></section>','<nav class="bttabs" id="btBans" aria-label="In-game battles"><button type="button" id="lbBan" hidden></button><button type="button" id="sbBan" hidden></button></nav>')
# --- the view is a page view (as About, Build): the Meta list, shelf and filter are hidden
rep('t === "lists" || t === "build"; }','t === "lists" || t === "build" || t === "battles"; }')
rep('(PGV(curTab) && curTab !== "build")','(PGV(curTab) && curTab !== "build")')
# --- Limited: on for the owner's test (C1), and the Meta panel
rep('  const lbOn = () => !LB_DEMO && Date.now() < Date.parse(LB.to);','''  const LB_TEST = true; // TEST ONLY (owner, Dec 22): the C1 Limited Battle as if it were on now. Set to false before this goes live
  if (LB_TEST) { LB.from = new Date(Date.now() - 5 * 864e5).toISOString(); LB.to = new Date(Date.now() + 9 * 864e5).toISOString(); }
  const lbOn = () => !LB_DEMO && Date.now() < Date.parse(LB.to);''')
rep('<section class="acc evr lbr" id="lbr-${k}"','<section class="acc lbr btp" id="lbr-${k}"')
rep('''<span class="evsub">${d.energy.map((e) => `<img src="en-${e}.svg?v=3" alt="${cap(e)}" width="15" height="15">`).join("")}<span class="lbpk">Hand-picked</span></span></span>''','''<span class="asub"><span class="asw"><b>Pick ${k + 1}</b> of ${lbDecks.length}</span></span></span>''')
rep('''p.innerHTML = `<div class="vwrap"><div class="vars"><div class="slide evs" data-k="0">${slideBody(d, d, -1)}</div></div></div>`;
    const inf''','''p.innerHTML = `<div class="dk2"><div class="dkl"><div class="vwrap"><div class="vars"><div class="slide" data-k="0">${slideBody(d, d, -1)}</div></div></div></div></div><button class="btl-x" type="button">Close <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
    const inf''')
rep('''  $("lbl").addEventListener("click", (e) => {
''','''  $("lbl").addEventListener("click", (e) => {
    if (e.target.closest(".btl-x")) { const sec = e.target.closest(".lbr"); lbClose(); sec.scrollIntoView({ block: "nearest" }); return; }
''')
# --- banners: Solo Battles (always) and Limited Battle (while it is on) share one row
i=s.index('if (bn) { bn.setAttribute("style", LB_BAND());'); j=s.index('lbBanShow(); }',i)+len('lbBanShow(); }')
s=s[:i]+'''sbBan(); if (bn) { bn.innerHTML = on ? `${CLK_I}<span>Limited</span><b>${lbLeft()}</b>` : ""; bn.setAttribute("aria-label", `${LB.name}, ${lbLeft(true)}`); lbBanShow(); }'''+s[j:]
rep('const b = bn.querySelector(".arow"); if (b) b.setAttribute("aria-pressed", String(on));','bn.setAttribute("aria-pressed", String(on));')
rep('''if (!bn.hidden) fitTop(); }''','''
    const sn = $("sbBan"), so = curTab === "battles"; sn.hidden = !sn.innerHTML || !data; sn.classList.toggle("on", so); sn.setAttribute("aria-pressed", String(so));
    }''')
a0='''  $("lbBan").addEventListener("click", () => { if (curTab === "limited") {'''
i=s.index(a0); j=s.index('// routed: setTab pushed /limited/',i); j=s.index('\n',j)
s=s[:i]+'''  const btGo = (t) => { if (curTab === t) { if (history.state && history.state.lb) history.back(); else lbLeave(); return; }
    const sw = curTab === "limited" || curTab === "battles"; // from one battle view to the other: the same history step
    if (!sw) lbFrom = { ev: curTab === "events", pk: curTab !== "events" && MV === "packs" };
    track(t + "-banner"); rtSwap = sw; try { setTab(t); } finally { rtSwap = false; } scrollTo({ top: 0 });
    if (!ROUTED) history[sw ? "replaceState" : "pushState"]({ lb: 1 }, "", location.pathname + location.search + "#" + t); };
  $("lbBan").addEventListener("click", () => btGo("limited")); $("sbBan").addEventListener("click", () => btGo("battles"));'''+s[j:]
rep('function syncRoute(push) { if (rtLock) return;','let rtSwap = false;\n  function syncRoute(push) { if (rtLock) return; const sw = rtSwap; ')
rep('history[push ? "pushState" : "replaceState"](push ? st :','history[push && !sw ? "pushState" : "replaceState"](push ? st :')
rep('''if (curTab === "limited" && !st.lb) lbLeave(); else if (st.lb && curTab !== "limited" && lbOn()) {''','''if ((curTab === "limited" || curTab === "battles") && !st.lb) lbLeave(); else if (st.lb && location.hash === "#battles") { if (curTab !== "battles") setTab("battles"); } else if (st.lb && curTab !== "limited" && lbOn()) {''')
rep('''if (a.dataset.tab === "lbBan") { if (curTab !== "limited") t.click(); }''','''if (a.dataset.tab === "sbBan") { if (curTab !== "battles") t.click(); }''')
rep('''  if (!lbOn()) { const l = $("fnavL"); if (l) l.hidden = true; }\n''','')
# --- setTab
rep('''    if (t === "limited" && !lbOn()) t = "decks";''','''    if (t === "limited" && !lbOn()) t = "battles"; // Limited is over: the Solo Battles part of the same page''')
rep('''    if (ab || nw) { if (openId) closeOpen(); evC''','''    { const bt = t === "battles"; $("btl").hidden = !bt; lbBanShow();
      if (bt) { if (openId) closeOpen(); evClose(); lbClose(); $("list").hidden = true; $("filtBtn").hidden = true; $("tabM").setAttribute("aria-selected", "false"); $("tabP").setAttribute("aria-selected", "false"); track("tab-battles"); sbLoad(); if (save) try { localStorage.setItem("pmq-tab", t); } catch (err) {} syncRoute(true); return; } }
    if (ab || nw) { if (openId) closeOpen(); evC''')
# --- routes
rep('limited: "/limited/", about: "/about/", new','limited: "/limited/", battles: "/battles/", about: "/about/", new')
rep('curTab === "limited" ? "limited" : curTab === "about"','curTab === "limited" ? "limited" : curTab === "battles" ? "battles" : curTab === "about"')
rep('["events", "packs", "limited", "about", "new"].find','["events", "packs", "limited", "battles", "about", "new"].find')
rep('limited: "Limited Battle decks", about: "About and FAQ"','limited: "Limited Battle decks", battles: "Decks for in-game battles", about: "About and FAQ"')
rep('limited: () => `${LB.name} Decks with QR Codes | Pocket Meta QR` };','limited: () => `${LB.name} Decks with QR Codes | Pocket Meta QR`, battles: () => "Pok\\u00e9mon TCG Pocket Solo Battle Decks for Every Mission | Pocket Meta QR" };')
rep('''if (s === "about" || s === "new") setTab(s); else if''','''if (s === "about" || s === "new" || s === "battles") setTab(s); else if''')
rep('lb: s === "limited" && push ? 1','lb: (s === "limited" || s === "battles") && push ? 1')
rep('/^#(events|limited)$/','/^#(events|limited|battles)$/')
rep('''if (id === "events" || (!(id && $(id)) && t0 === "events")) setTab("events", false);''','''if (id === "battles" || (!(id && $(id)) && t0 === "battles")) setTab("battles", false);
      else if (id === "events" || (!(id && $(id)) && t0 === "events")) setTab("events", false);''')
# --- Solo Battles block
JS=open('preview/battles/solo.js',encoding='utf8').read(); CSS=open('preview/battles/solo.css',encoding='utf8').read()
rep('  // Tabs: remembered in this browser; #events opens the events tab, #limited the Limited Battle tab\n',JS+'  // Tabs: remembered in this browser; #events opens the events tab, #limited the Limited Battle tab\n')
rep('/* Nov 22: selected = a dark slate fill with white text, as in the game (#4c5c74;',CSS+'/* Nov 22: selected = a dark slate fill with white text, as in the game (#4c5c74;')
# --- the preview only: battles.json next to the page; the battle views are not remembered as the last tab (the live page shares this storage)
rep('fetch("battles.json"','fetch("battles-preview/battles.json"')
rep('sbLoad(); if (save) try { localStorage.setItem("pmq-tab", t); } catch (err) {} syncRoute','sbLoad(); syncRoute')
rep('lbApply(); if (save) try { localStorage.setItem("pmq-tab", t); } catch (err) {} syncRoute','lbApply(); syncRoute')
s=re.sub(r'<link rel="canonical"[^>]*>','',s,count=1)
open(sys.argv[2],'w',encoding='utf8').write(s); print('battles preview: patches',n)
