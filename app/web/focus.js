// Focus mode: less at once. One next step on the Dashboard, sized for one sitting and tied to the centre of your story;
// tools stay out of the sidebar until your world uses them; untouched tools explain how to begin in three steps.
// Settings → Focus mode turns it off.
"use strict";

const Focus = {
  on: () => M.settings.focus !== false,
  centre: () => (M.world.focusCentre && M.entries.get(M.world.focusCentre)) || null,
  // which tools the world already uses (everything else waits until it does)
  started(view) {
    const any = t => entriesOf(t).length > 0, dated = () => (typeof CalX !== "undefined" ? CalX.datedItems().length : 0);
    switch (view) {
      case "timeline": case "worldat": return dated() > 0;
      case "calendar": { const c = M.world.calendar || {}; return dated() >= 3 || (c.moons || []).length > 0 || (c.weekdays || []).length > 0 || any("holiday"); }
      case "story": return any("chapter") || any("scene") || any("book");
      case "boards": return (M.world.boards || []).length > 0;
      case "maps": case "mapmaker": return any("map");
      case "heraldry": return [...M.entries.values()].some(e => e.arms || e.sigils);
      case "alchemy": return any("ingredient") || any("potion") || any("ritual");
      case "relations": case "family": return [...M.entries.values()].some(e => (e.fields?.relations || []).length);
      case "glossary": return any("term") || any("language");
      case "gallery": return [...M.entries.values()].some(e => (e.images || []).length);
      case "gm": return any("session") || [...M.entries.values()].some(e => e.stats);
      default: return true;          // generators and housekeeping tools are always ready
    }
  },
  // links both ways: [[links]] in the text, link fields, relationships
  graph() {
    const out = new Map(), add = (a, b) => { if (!a || !b || a === b || !M.entries.has(b)) return; (out.get(a) || out.set(a, new Set()).get(a)).add(b); (out.get(b) || out.set(b, new Set()).get(b)).add(a); };
    for (const e of M.entries.values()) {
      for (const n of linksIn(e.body)) add(e.id, Idx.find(n)?.id);
      for (const v of Object.values(e.fields || {})) for (const x of [].concat(v)) if (typeof x === "string") add(e.id, x); else if (x?.to) add(e.id, x.to);
    }
    return out;
  },
  near() {        // entry id → distance from the centre (0, 1, 2)
    const c = Focus.centre(), d = new Map(); if (!c) return d;
    const g = Focus.graph(); d.set(c.id, 0); let front = [c.id];
    for (let k = 1; k <= 2; k++) { const nx = []; for (const id of front) for (const o of g.get(id) || []) if (!d.has(o)) { d.set(o, k); nx.push(o); } front = nx; }
    return d;
  },
  skipped: key => (M.state.focusSkip || {})[key] === new Date().toISOString().slice(0, 10),
  skip(key) { M.state.focusSkip = { ...(M.state.focusSkip || {}), [key]: new Date().toISOString().slice(0, 10) }; saveState(); },
  // every possible next step, best first; each is small enough for one sitting
  steps() {
    const out = [], c = Focus.centre(), near = Focus.near(), real = e => e && e.status !== "scrapped" && !["map", "note"].includes(e.type) && !(e.tags || []).includes("worldbuilding");
    const nearList = [...near.entries()].filter(([id]) => real(M.entries.get(id))).sort((a, b) => a[1] - b[1]).map(([id]) => M.entries.get(id));
    const go = id => () => { Entry.editing.add(id); open(id); };      // opens the entry ready to write
    if (!c) out.push({ key: "centre", text: tf("Choose the centre of your story", "Изберете центъра на историята"),
      why: tf("One entry everything else grows from — a person, a place, an object or an event. Suggestions will start from it.", "Един запис, от който расте всичко — човек, място, предмет или събитие. Предложенията ще тръгват от него."),
      label: tf("Choose", "Избери"), act: () => Focus.pickCentre() });
    if (!(M.world.about || "").trim()) out.push({ key: "about", text: tf("Say what your world is like in two sentences", "Кажете какъв е светът ви в две изречения"),
      why: tf("Its mood, its time, what makes it yours. The AI helper uses this too.", "Настроението, времето, какво го прави ваш. AI помощникът също го ползва."), label: tf("Write it", "Напиши"), act: () => Panes.show({ view: "settings" }) });
    if (c && words(c.body) < 150) out.push({ key: "centre-text:" + c.id, text: tf(`Write about ${c.title}`, `Пишете за ${c.title}`),
      why: tf("Who or what it is, what it wants or does, and why it matters to the story. A few paragraphs are plenty.", "Кой или какво е, какво иска или прави и защо е важно. Няколко абзаца стигат."), label: tf("Open it", "Отвори"), act: go(c.id) });
    // names mentioned near the centre that have no entry yet
    const seen = new Set();
    for (const e of [c, ...nearList].filter(Boolean)) for (const n of linksIn(e.body)) if (!Idx.find(n) && !seen.has(norm(n))) { seen.add(norm(n));
      out.push({ key: "missing:" + norm(n), text: tf(`Create “${n}”`, `Създайте „${n}“`), why: tf(`${e.title} mentions it, but it has no entry yet.`, `${e.title} го споменава, но още няма запис.`), label: tf("Create", "Създай"), act: () => createFromMissing(n) }); }
    for (const e of nearList) if (e.id !== c?.id && words(e.body) < 60) out.push({ key: "thin:" + e.id, text: tf(`Write a few lines about ${e.title}`, `Напишете няколко реда за ${e.title}`),
      why: tf(`It is close to ${c.title}, but has only ${words(e.body)} words.`, `Близо е до ${c.title}, но има само ${words(e.body)} думи.`), label: tf("Open it", "Отвори"), act: go(e.id) });
    for (const e of nearList) if (e.type === "event" && !e.fields?.date) out.push({ key: "date:" + e.id, text: tf(`Give “${e.title}” a date`, `Дайте дата на „${e.title}“`),
      why: tf("Then it appears on the timeline and the calendar by itself. A year is enough, like 512 AF.", "Тогава се появява сам в хрониката и календара. Стига година, напр. 512 AF."), label: tf("Open it", "Отвори"), act: go(e.id) });
    const places = nearList.filter(e => e.type === "location");
    if (places.length >= 3 && !entriesOf("map").length) out.push({ key: "firstmap", text: tf("Make your first map", "Направете първата си карта"),
      why: tf(`You have ${places.length} places around ${c.title}. Trace a map you drew, or draw a quick outline.`, `Имате ${places.length} места около ${c.title}. Прерисувайте своя карта или начертайте контур.`), label: tf("Make a map", "Създай карта"), act: () => Panes.show({ view: "mapmaker" }) });
    const pinned = new Set(entriesOf("map").flatMap(m => (m.map?.pins || []).map(p => p.entry)));
    const mainMap = entriesOf("map")[0];
    if (mainMap) for (const p of places) if (!pinned.has(p.id)) out.push({ key: "pin:" + p.id, text: tf(`Put ${p.title} on your map`, `Сложете ${p.title} на картата`),
      why: tf(`Open “${mainMap.title}”, choose Pin, click where ${p.title} is, and pick it.`, `Отворете „${mainMap.title}“, изберете Пин, щракнете къде е ${p.title} и го изберете.`), label: tf("Open the map", "Отвори картата"), act: () => Panes.show({ view: "map", id: mainMap.id }) });
    const chars = nearList.filter(e => e.type === "character");
    if (chars.length >= 2) for (const ch of chars) if (!Entry.relationsOf(ch).length) out.push({ key: "rel:" + ch.id, text: tf(`Say who ${ch.title} is tied to`, `Кажете с кого е свързан(а) ${ch.title}`),
      why: tf("Edit → Relationships: a parent, a rival, a teacher… Family trees and the relationship web draw themselves from these.", "Промени → Връзки: родител, съперник, учител… Родословията и мрежата се рисуват сами от тях."), label: tf("Open it", "Отвори"), act: go(ch.id) });
    // anything else from I'm stuck, things near the centre first
    const fo = Checks.fleshOut().filter(x => x.id && M.entries.has(x.id)).sort((a, b) => ((near.has(a.id) ? 0 : 100) - a.score) - ((near.has(b.id) ? 0 : 100) - b.score));
    for (const x of fo.slice(0, 8)) out.push({ key: "fo:" + x.kind + ":" + x.id, text: tf(`Work on ${titleOf(x.id)}`, `Поработете върху ${titleOf(x.id)}`), why: x.why, label: tf("Open it", "Отвори"), act: go(x.id) });
    const keys = new Set(); return out.filter(s => !keys.has(s.key) && keys.add(s.key) && !Focus.skipped(s.key));
  },
  async pickCentre() {
    const res = await modal(tf("The centre of your story", "Центърът на историята"), `<p class="muted small" style="margin-top:0">${tf("Pick the entry your story turns around — a person, a place, an object or an event. Next steps will grow outward from it. You can change it any time.", "Изберете записа, около който се върти историята. Следващите стъпки ще растат от него. Може да го смените по всяко време.")}</p><div data-lp></div>
      <div class="faint small" style="margin-top:8px">${tf("No entry for it yet? Type its name and choose “Create”.", "Още няма запис? Напишете името и изберете „Създай“.")}</div>`,
      { buttons: [{ label: t("Cancel"), value: null }, { label: t("Save"), cls: "primary", value: ov => ov._ids?.[0] || null }],
        onOpen: ov => { Entry.linkPicker($("[data-lp]", ov), Focus.centre() ? [Focus.centre().id] : [], null, ids => { ov._ids = ids; }, true); setTimeout(() => $("[data-lp] input", ov)?.focus(), 50); } });
    if (!res) return; M.world.focusCentre = res; await saveWorld(); Panes.refresh(); Nav.render();
  },
};

// ---------------------------------------------------------------- the Dashboard card: one next step
(() => {
  const view = Views.dashboard;
  Views.dashboard = (el, r, pane) => {
    view(el, r, pane);
    if (!Focus.on()) return;
    const wrap = $(".pane-body .wrap", el); if (!wrap) return;
    let i = 0; const steps = Focus.steps(), c = Focus.centre();
    const card = document.createElement("div"); card.className = "card focus-card";
    const draw = () => {
      const s = steps[i];
      card.innerHTML = `<div class="row" style="align-items:flex-start"><div style="flex:1">
          <div class="faint small">${tf("Your next step", "Следваща стъпка")}${c ? ` · ${tf("centre", "център")}: <a href="#" data-centre>${esc(c.title)}</a>` : ""}</div>
          ${s ? `<div class="focus-text">${esc(s.text)}</div><div class="muted small">${esc(s.why)}</div>`
              : `<div class="focus-text">${tf("Nothing urgent. Write whatever you feel like today.", "Нищо спешно. Пишете каквото ви се иска днес.")}</div>`}
        </div><span class="focus-count faint small">${steps.length ? `${i + 1} / ${steps.length}` : ""}</span></div>
        <div class="row" style="margin-top:10px">${s ? `<button class="btn primary small" data-do>${esc(s.label)}</button><button class="btn small ghost" data-other>${tf("Something else", "Нещо друго")}</button><button class="btn small ghost" data-skip>${tf("Skip for today", "Пропусни за днес")}</button>` : ""}
          <span class="spacer"></span>${!c ? "" : `<button class="btn small ghost" data-change>${tf("Change centre", "Смени центъра")}</button>`}</div>`;
      $("[data-do]", card)?.addEventListener("click", () => s.act());
      $("[data-other]", card)?.addEventListener("click", () => { i = (i + 1) % steps.length; draw(); });
      $("[data-skip]", card)?.addEventListener("click", () => { Focus.skip(s.key); steps.splice(i, 1); if (i >= steps.length) i = 0; draw(); });
      $("[data-change]", card)?.addEventListener("click", () => Focus.pickCentre());
      $("[data-centre]", card)?.addEventListener("click", ev => { ev.preventDefault(); open(c.id); });
    };
    draw(); wrap.prepend(card);
    // the long "to fill in" list is what overwhelms: fold it to one line (I'm stuck still has everything)
    const title = [...wrap.querySelectorAll(".section-title")].find(x => x.querySelector('[data-go="stuck"]'));
    const list = title?.nextElementSibling;
    if (title && list) { list.hidden = true;
      title.innerHTML = `${t("To fill in")} <button class="btn small ghost" data-showfo>${tf("Show the list", "Покажи списъка")}</button>`;
      $("[data-showfo]", title).onclick = ev => { list.hidden = !list.hidden; ev.target.textContent = list.hidden ? tf("Show the list", "Покажи списъка") : tf("Hide the list", "Скрий списъка"); }; }
  };
})();

// sidebar: only tools the world already uses — see Nav.pins in main.js

// ---------------------------------------------------------------- how to begin, on tools you haven't started
const GUIDES = {
  timeline: [["Open an event, or make one (＋ New entry → Event) — for example “The Fall”.", "Отворете събитие или направете ново (＋ Нов запис → Събитие) — напр. „Падането“."],
    ["Press Edit and write its Date: just a year is fine, like 1 AF, or 14.3.512 AF.", "Натиснете Промени и попълнете Дата: стига година, напр. 1 AF, или 14.3.512 AF."],
    ["That's all: it appears here. Births and deaths on characters add life bars.", "Това е всичко: появява се тук. Раждания и смърти на персонажи добавят линии на живота."]],
  worldat: [["Give a few events, births and deaths a date.", "Дайте дата на няколко събития, раждания и смърти."], ["Come back here and pick a year.", "Върнете се тук и изберете година."], ["You'll see who was alive and what stood then.", "Ще видите кой е бил жив и какво е имало тогава."]],
  calendar: [["You don't need a calendar yet: dates work with plain Month 1–12.", "Още не ви трябва календар: датите работят с месеци 1–12."],
    ["When you want, name your eras and months in Settings → World calendar.", "Когато искате, именувайте епохи и месеци в Настройки → Календар."],
    ["Moons, seasons and holidays come later, only if your story needs them (⚙ on this page).", "Луни, сезони и празници — по-късно, само ако историята ги иска (⚙ тук)."]],
  story: [["Make a book (＋ Book) — even a working title is fine.", "Направете книга (＋ Книга) — стига и работно заглавие."], ["Add Chapter 1, and a scene inside it.", "Добавете Глава 1 и сцена в нея."], ["Write the scene. Reordering, outlines and compiling are there when you need them.", "Напишете сцената. Подредбата, плановете и компилирането са тук, когато ви потрябват."]],
  boards: [["＋ New corkboard — call it after what you're puzzling over.", "＋ Ново корково табло — кръстете го на това, над което мислите."], ["Add the entries involved and a few notes.", "Добавете записите и няколко бележки."], ["Tie them with string (〰) to see how they connect.", "Свържете ги с конец (〰), за да видите връзките."]],
  maps: [["Press ✦ Make a map.", "Натиснете ✦ Създай карта."], ["Trace a map you drew (⇪), or draw a quick outline with ✎ Draw land. Save it.", "Прерисувайте своя карта (⇪) или начертайте контур с ✎ Начертай суша. Запазете."], ["Pin only the places you've already written about.", "Закачете само местата, за които вече сте писали."]],
  heraldry: [["Open an entry with a picture of a sigil, or add one with ＋ New sigil.", "Отворете запис с картина на сигил или добавете с ＋ Нов сигил."], ["Rest the mouse on the picture and press ⛨ to name it and say what it marks.", "Задръжте мишката върху картината и натиснете ⛨, за да го наречете и кажете какво бележи."], ["For a house or faction, ⛨ Add a coat of arms makes arms. Both show here.", "За род или фракция ⛨ Добави герб създава герб. И двете се показват тук."]],
  alchemy: [["Make an Ingredient entry for one thing your alchemists use.", "Направете запис Съставка за нещо, което алхимиците ползват."], ["Make a Potion or Ritual and list the ingredient in it.", "Направете Отвара или Ритуал и впишете съставката."], ["This page links them up by itself.", "Тази страница ги свързва сама."]],
  relations: [["Open a character and press Edit.", "Отворете персонаж и натиснете Промени."], ["Under Relationships, add one: a rival, a teacher, a sibling…", "Под Връзки добавете една: съперник, учител, брат…"], ["This web draws itself from them.", "Тази мрежа се рисува сама от тях."]],
  family: [["Open a character and press Edit.", "Отворете персонаж и натиснете Промени."], ["Under Relationships, add a parent, child or spouse.", "Под Връзки добавете родител, дете или съпруг(а)."], ["The family tree draws itself here.", "Родословието се рисува само тук."]],
  glossary: [["When you invent a word, make a Glossary term entry for it.", "Когато измислите дума, направете запис Термин за нея."], ["For a language, make a Language entry with a few sample names.", "За език направете запис Език с няколко примерни имена."], ["They gather here, and the name generator can use them.", "Събират се тук, а генераторът на имена може да ги ползва."]],
  gallery: [["Drag a picture onto any entry's page.", "Плъзнете картина върху страницата на запис."], ["Or add pictures to a mood board.", "Или ги добавете в табло с настроение."], ["Every picture in the world shows here.", "Всички картини от света се виждат тук."]],
  gm: [["Only if you run games for players — otherwise you can ignore this page.", "Само ако водите игри — иначе може да пренебрегнете тази страница."], ["Start session makes your session notes.", "Започни сесия прави бележките за сесията."], ["Stat blocks, encounters and dice are in the tabs above.", "Характеристики, срещи и зарове са в разделите горе."]],
};
for (const v of Object.keys(GUIDES)) {
  const view = Views[v]; if (!view) continue;
  Views[v] = (el, r, pane) => {
    const res = view(el, r, pane);
    if (Focus.on() && !Focus.started(v)) {
      const wrap = $(".pane-body .wrap", el) || $(".pane-body", el);
      if (wrap && !wrap.querySelector(".guide-card")) {
        const g = document.createElement("div"); g.className = "card guide-card";
        g.innerHTML = `<div class="faint small">${tf("How to begin", "Как да започнете")}</div><ol>${GUIDES[v].map(s => `<li>${esc(tf(s[0], s[1]))}</li>`).join("")}</ol>
          <div class="faint small">${tf("You don't have to do this now. This page waits until your story needs it.", "Не е нужно да го правите сега. Страницата чака, докато историята има нужда от нея.")}</div>`;
        wrap.prepend(g);
      }
    }
    return res;
  };
}

// ---------------------------------------------------------------- Settings → Focus mode
(() => {
  const view = Views.settings;
  Views.settings = (el, r, pane) => {
    view(el, r, pane);
    const host = $("[data-theme-editor]", el); if (!host) return;
    const card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<h3>${tf("Focus mode", "Режим фокус")}</h3><p class="muted small">${tf("Less at once: one next step on the Dashboard, tied to the centre of your story; tools stay out of the sidebar until your world uses them; tools you haven't started explain how to begin.", "По-малко наведнъж: една следваща стъпка на таблото, свързана с центъра на историята; инструментите не са в лентата, докато светът не ги ползва; незапочнатите обясняват как да започнете.")}</p>
      <label class="small"><input type="checkbox" data-focus ${Focus.on() ? "checked" : ""}> ${tf("Focus mode on", "Режим фокус включен")}</label>
      <div class="row" style="margin-top:8px"><span class="small faint">${tf("Centre of the story", "Център на историята")}: ${Focus.centre() ? esc(Focus.centre().title) : "—"}</span><button class="btn small ghost" data-centre>${tf("Choose", "Избери")}</button></div>`;
    host.before(card);
    $("[data-focus]", card).onchange = async e => { M.settings = await api("settings", { focus: e.target.checked }); Nav.render(); toast(t("Saved")); };
    $("[data-centre]", card).onclick = () => Focus.pickCentre();
  };
})();
