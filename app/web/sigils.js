// Sigils: any picture on an entry can be marked as a sigil (name, kind, meaning, and the other entries it marks).
// Stored on the entry that holds the picture: e.sigils = { "<file>": { name, kind, meaning, usedBy: [ids] } }.
// Heraldry & sigils lists every sigil and coat of arms in the world.
const Sigils = {
  KINDS: [["heraldic", "Heraldic", "Хералдически"], ["magical", "Magical", "Магически"], ["religious", "Religious", "Религиозен"], ["other", "Other", "Друг"]],
  kindName: k => { const x = Sigils.KINDS.find(y => y[0] === k) || Sigils.KINDS[3]; return tf(x[1], x[2]); },
  // every sigil in the world (only pictures that are still on their entry)
  all() {
    const out = [];
    for (const e of M.entries.values()) for (const [file, s] of Object.entries(e.sigils || {}))
      if ((e.images || []).includes(file)) out.push({ ...s, file, owner: e, usedBy: (s.usedBy || []).filter(id => id !== e.id && M.entries.has(id)) });
    return out.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  },
  on: id => Sigils.all().filter(s => s.owner.id === id || s.usedBy.includes(id)),
  get: (id, file) => M.entries.get(id)?.sigils?.[file] || null,
  async put(id, file, data) {
    const cur = M.entries.get(id); const sig = { ...(cur.sigils || {}) };
    if (data) sig[file] = data; else delete sig[file];
    const next = { ...cur, sigils: sig }; if (!Object.keys(sig).length) delete next.sigils;
    await saveEntry(next, null, false);
  },

  // the sigil window: name, kind, meaning, also marks…, replace the picture, stop being a sigil
  async edit(id, file) {
    const e = M.entries.get(id); if (!e) return;
    const was = Sigils.get(id, file);
    let s = { name: "", kind: "heraldic", meaning: "", usedBy: [], ...(was || {}) }, picture = file;
    const res = await modal(`⛨ ${tf("Sigil", "Сигил")} · ${e.title}`, `<div class="grid" style="grid-template-columns:150px minmax(0,1fr);gap:16px;align-items:start">
      <div><div class="sig-pic" data-pic style="background-image:url('${img(picture)}')"></div>
        <button class="btn small ghost" data-rep style="width:100%;margin-top:8px">⇄ ${tf("Replace picture…", "Смени картината…")}</button>
        <div class="faint small" style="margin-top:6px">${tf("Name, meaning and places stay.", "Името, значението и местата остават.")}</div></div>
      <div>
        <label class="small faint">${tf("Name", "Име")}</label><input class="input" data-name value="${esc(s.name)}" placeholder="${tf("e.g. Sigil of the Ashen Crown", "напр. Знакът на Пепелната корона")}">
        <label class="small faint" style="display:block;margin-top:10px">${tf("Kind", "Вид")}</label>
        <div class="row" style="flex-wrap:wrap;gap:6px" data-kinds>${Sigils.KINDS.map(([k, en, bg]) => `<span class="chip ${s.kind === k ? "on" : ""}" data-kind="${k}">${esc(tf(en, bg))}</span>`).join("")}</div>
        <label class="small faint" style="display:block;margin-top:10px">${tf("Meaning", "Значение")}</label><textarea class="input" data-meaning rows="3" placeholder="${tf("What it stands for, what it does, who may bear it…", "Какво означава, какво прави, кой може да го носи…")}">${esc(s.meaning)}</textarea>
        <label class="small faint" style="display:block;margin-top:10px">${tf("Also marks", "Бележи също")}</label><div data-used></div>
        <div class="faint small" style="margin-top:4px">${tf("Other places, people or things that bear this sigil. It shows on their pages too.", "Други места, хора или неща с този сигил. Показва се и на техните страници.")}</div>
      </div></div>`, {
      wide: true,
      buttons: [...(was ? [{ label: tf("Not a sigil", "Не е сигил"), cls: "ghost", value: "unmark" }] : []), { label: t("Cancel"), value: null },
        { label: was ? tf("Save", "Запази") : tf("Mark as sigil", "Отбележи като сигил"), cls: "primary", value: ov => ({ ...s, name: $("[data-name]", ov).value.trim(), meaning: $("[data-meaning]", ov).value.trim() }) }],
      onOpen: ov => {
        $("[data-name]", ov).focus();
        $$("[data-kind]", ov).forEach(c => c.onclick = () => { s.kind = c.dataset.kind; $$("[data-kind]", ov).forEach(x => x.classList.toggle("on", x === c)); });
        Entry.linkPicker($("[data-used]", ov), (s.usedBy || []).filter(x => x !== id), ["location", ...M.world.types.map(x => x.key).filter(k => k !== "location")], ids => s.usedBy = ids.filter(x => x !== id));
        $("[data-rep]", ov).onclick = async () => { const f = await Sigils.pickAndReplace(id, picture); if (f) { picture = f; $("[data-pic]", ov).style.backgroundImage = `url('${img(f)}')`; } };
      },
    });
    if (res === "unmark") { await Sigils.put(id, picture, null); toast(tf("No longer a sigil. The picture stays on the entry.", "Вече не е сигил. Картината остава в записа.")); }
    else if (res) { if (!res.name) res.name = e.title; await Sigils.put(id, picture, res); }
    Panes.refresh();
  },

  // swap one picture for another on the entry; a sigil keeps everything except the picture
  async replace(id, oldFile, newFile) {
    const cur = M.entries.get(id); if (!cur) return;
    const next = { ...cur, images: (cur.images || []).map(f => f === oldFile ? newFile : f) };
    if (cur.sigils?.[oldFile]) { const sig = { ...cur.sigils }; sig[newFile] = sig[oldFile]; delete sig[oldFile]; next.sigils = sig; }
    await saveEntry(next, null, false);
  },
  pickFile: () => new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.onchange = () => res(i.files[0] || null); i.click(); }),
  async pickAndReplace(id, oldFile) {
    const file = await Sigils.pickFile(); if (!file) return null;
    const [f] = await Entry.upload([file]); if (!f) return null;
    await Sigils.replace(id, oldFile, f);
    toast(tf("Picture replaced.", "Картината е сменена.")); return f;
  },

  // a new sigil from the Heraldry & sigils page: choose who it belongs to, then its picture
  async add() {
    let owner = "";
    const ok = await modal(`⛨ ${tf("New sigil", "Нов сигил")}`, `<div class="small" style="margin-bottom:6px">${tf("Whose sigil is it? (a house, an order, a god, a place…) The picture goes into that entry's images.", "Чий е сигилът? (род, орден, бог, място…) Картината отива в изображенията на този запис.")}</div><div data-owner></div>`, {
      buttons: [{ label: t("Cancel"), value: false }, { label: tf("Choose picture…", "Изберете картина…"), cls: "primary", value: true }],
      onOpen: ov => Entry.linkPicker($("[data-owner]", ov), [], null, ids => owner = ids[ids.length - 1] || "", true),
    });
    if (!ok) return;
    if (!owner || !M.entries.get(owner)) return toast(tf("Choose an entry first.", "Първо изберете запис."), "error");
    const file = await Sigils.pickFile(); if (!file) return;
    const [f] = await Entry.upload([file]); if (!f) return;
    const cur = M.entries.get(owner); await saveEntry({ ...cur, images: [...(cur.images || []), f] }, null, false);
    await Sigils.edit(owner, f);
  },

  card(list, id) {
    return `<div class="card sig-card"><h3>⛨ ${tf("Sigils", "Сигили")}</h3>${list.map(s => `<div class="sig-row">
      <div class="sig-pic small" data-lb="${esc(s.file)}" style="background-image:url('${img(s.file)}')"></div>
      <div style="flex:1;min-width:0"><div><b>${esc(s.name || s.owner.title)}</b> <span class="faint small">${esc(Sigils.kindName(s.kind))}</span></div>
        ${s.meaning ? `<div class="small">${esc(s.meaning)}</div>` : ""}
        ${s.owner.id !== id ? `<div class="small faint">${tf("sigil of", "сигил на")} ${chipFor(s.owner.id)}</div>` : s.usedBy.length ? `<div class="small faint">${tf("also on", "също на")} ${s.usedBy.map(x => chipFor(x)).join(" ")}</div>` : ""}
      </div>${s.owner.id === id ? `<button class="btn small ghost" data-sigedit="${esc(s.file)}" title="${tf("Edit sigil", "Промени сигила")}">✎</button>` : ""}</div>`).join("")}</div>`;
  },
};

// entry pages: ⛨ and ⇄ on every picture, a label on sigils, and a Sigils card (own sigils and ones that mark this entry)
(() => {
  const view = Views.entry;
  Views.entry = (el, route, pane) => {
    view(el, route, pane);
    const e = M.entries.get(route.id); if (!e || Entry.editing.has(e.id)) return;
    const gal = $(".entry-side .gallery", el);
    if (gal) $$(".img[data-img]", gal).forEach(d => {
      const f = d.dataset.img, s = e.sigils?.[f];
      const bar = document.createElement("div"); bar.className = "img-tools";
      bar.innerHTML = `<button class="btn small" data-sig title="${s ? tf("Edit sigil", "Промени сигила") : tf("Mark as sigil", "Отбележи като сигил")}">⛨</button><button class="btn small" data-rep title="${tf("Replace picture", "Смени картината")}">⇄</button>`;
      d.append(bar);
      if (s) { d.classList.add("is-sigil"); const l = document.createElement("div"); l.className = "sig-label"; l.textContent = "⛨ " + (s.name || e.title); d.append(l); }
      $("[data-sig]", bar).onclick = ev => { ev.stopPropagation(); Sigils.edit(e.id, f); };
      $("[data-rep]", bar).onclick = async ev => { ev.stopPropagation(); if (await Sigils.pickAndReplace(e.id, f)) Panes.refresh(); };
      // removing a sigil's picture asks first, because the sigil goes with it
      const rm = $("[data-rm]", d);
      if (s && rm) rm.onclick = async ev => {
        ev.stopPropagation();
        if (!await confirmBox(tf(`Remove the sigil “${s.name || e.title}” and its picture from this entry?`, `Да се премахне ли сигилът „${s.name || e.title}“ и картината му от записа?`), tf("Remove", "Премахни"))) return;
        const cur = M.entries.get(e.id), sig = { ...(cur.sigils || {}) }; delete sig[f];
        const next = { ...cur, images: (cur.images || []).filter(x => x !== f), sigils: sig }; if (!Object.keys(sig).length) delete next.sigils;
        await saveEntry(next, null, false); Panes.refresh();
      };
    });
    const list = Sigils.on(e.id);
    const side = $(".entry-side", el);
    if (list.length && side) {
      const box = document.createElement("div"); box.innerHTML = Sigils.card(list, e.id);
      const imgCard = gal?.closest(".card"); imgCard ? imgCard.before(box.firstElementChild) : side.append(box.firstElementChild);
      $$("[data-lb]", side).forEach(x => x.onclick = () => lightbox(img(x.dataset.lb)));
      $$("[data-sigedit]", side).forEach(b => b.onclick = () => Sigils.edit(e.id, b.dataset.sigedit));
    }
  };
})();

// Heraldry & sigils: every sigil and coat of arms, searchable
Views.heraldry = (el, r, pane) => {
  const st = Views.heraldry.st || (Views.heraldry.st = { q: "", kind: "all", type: "" });
  const sigils = Sigils.all(), arms = sortByTitle([...M.entries.values()].filter(e => e.arms));
  const without = sortByTitle([...M.entries.values()].filter(e => !e.arms && HER.types.includes(e.type) && e.status !== "scrapped" && ["faction", "government", "location"].includes(e.type)));
  const items = [
    ...sigils.map(s => ({ sig: s, name: s.name || s.owner.title, kind: s.kind || "other", owner: s.owner, text: [s.name, s.meaning, s.owner.title, ...s.usedBy.map(id => M.entries.get(id)?.title)].join(" ") })),
    ...arms.map(e => ({ arms: e, name: e.title, kind: "arms", owner: e, text: [e.title, e.arms.motto, HER.blazon(e.arms)].join(" ") })),
  ];
  const types = [...new Set(items.map(i => i.owner.type))];
  const norm = s => String(s || "").toLowerCase();
  const draw = () => {
    const shown = items.filter(i => (st.kind === "all" || i.kind === st.kind) && (!st.type || i.owner.type === st.type) && (!st.q || norm(i.text).includes(norm(st.q))))
      .sort((a, b) => a.name.localeCompare(b.name));
    $("[data-grid]", el).innerHTML = shown.length ? `<div class="her-grid">${shown.map(i => i.sig ? `<div class="her-item sig-item" data-open-owner="${i.owner.id}">
        <div class="sig-pic" style="background-image:url('${img(i.sig.file)}')"></div><div class="t">${esc(i.name)}</div>
        <div class="faint small">${esc(Sigils.kindName(i.kind))} · ${esc(i.owner.title)}</div>
        ${i.sig.usedBy.length ? `<div class="faint small">${tf("also on", "също на")} ${i.sig.usedBy.length}</div>` : ""}
        <div class="her-tools"><button class="btn small" data-sig="${i.owner.id}" data-file="${esc(i.sig.file)}" title="${tf("Edit sigil", "Промени сигила")}">✎</button><button class="btn small" data-rep="${i.owner.id}" data-file="${esc(i.sig.file)}" title="${tf("Replace picture", "Смени картината")}">⇄</button></div></div>`
      : `<div class="her-item" data-her="${i.owner.id}">${HER.svg(i.arms.arms, 110)}<div class="t">${esc(i.name)}</div><div class="faint small">${tf("Coat of arms", "Герб")} · ${esc(typeName(i.owner.type))}</div></div>`).join("")}</div>`
      : `<div class="empty">${items.length ? tf("Nothing matches.", "Няма съвпадения.") : tf("No sigils or coats of arms yet. On any entry's page, rest the mouse on a picture and press ⛨ to mark it as a sigil — or press ＋ New sigil above.", "Още няма сигили и гербове. На страницата на запис задръжте мишката върху картина и натиснете ⛨ — или ＋ Нов сигил горе.")}</div>`;
    $$("[data-open-owner]", el).forEach(x => x.onclick = ev => { if (!ev.target.closest("button")) Panes.show({ view: "entry", id: x.dataset.openOwner }, pane); });
    $$("[data-sig]", el).forEach(b => b.onclick = ev => { ev.stopPropagation(); Sigils.edit(b.dataset.sig, b.dataset.file); });
    $$("[data-rep]", el).forEach(b => b.onclick = async ev => { ev.stopPropagation(); if (await Sigils.pickAndReplace(b.dataset.rep, b.dataset.file)) Panes.refresh(); });
    $$("[data-her]", el).forEach(x => x.onclick = () => HER.editEntry(x.dataset.her).then(() => Panes.refresh()));
  };
  const chip = (k, label) => `<span class="chip ${st.kind === k ? "on" : ""}" data-k="${k}">${esc(label)}</span>`;
  el.innerHTML = paneHead(`⛨ ${tf("Heraldry & sigils", "Хералдика и сигили")}`, `<button class="btn small primary" data-new>＋ ${tf("New sigil", "Нов сигил")}</button>`, pane) + `<div class="pane-body"><div class="wrap wide">
    <p class="muted">${tf("Every sigil and coat of arms in your world. A sigil is any picture on an entry marked with ⛨; arms are made with ⛨ Add a coat of arms on a faction, house, place or ruler.", "Всички сигили и гербове в света ви. Сигил е всяка картина на запис, отбелязана с ⛨; гербовете се създават с ⛨ Добави герб на фракция, род, място или владетел.")}</p>
    <div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:12px">
      <input class="input" data-q placeholder="${tf("Search names, meanings, places…", "Търсене по име, значение, място…")}" value="${esc(st.q)}" style="max-width:280px">
      <div class="row" style="flex-wrap:wrap;gap:6px">${chip("all", tf("All", "Всички"))}${Sigils.KINDS.map(([k, en, bg]) => chip(k, tf(en, bg))).join("")}${chip("arms", tf("Coats of arms", "Гербове"))}</div>
      ${types.length > 1 ? `<select class="input" data-type style="width:auto"><option value="">${tf("Any owner", "Всеки притежател")}</option>${types.map(ty => `<option value="${esc(ty)}" ${st.type === ty ? "selected" : ""}>${esc(typeName(ty))}</option>`).join("")}</select>` : ""}
    </div>
    <div data-grid></div>
    ${without.length && (st.kind === "all" || st.kind === "arms") ? `<div class="section-title">${tf("Without arms", "Без герб")} (${without.length})</div><div class="row" style="flex-wrap:wrap;gap:6px">${without.slice(0, 60).map(e => `<span class="chip" data-add="${e.id}">⛨ ${esc(e.title)}</span>`).join("")}</div>` : ""}
    </div></div>`;
  $("[data-q]", el).oninput = ev => { st.q = ev.target.value; draw(); };
  $$("[data-k]", el).forEach(c => c.onclick = () => { st.kind = c.dataset.k; Views.heraldry(el, r, pane); });
  $("[data-type]", el)?.addEventListener("change", ev => { st.type = ev.target.value; draw(); });
  $("[data-new]", el).onclick = () => Sigils.add();
  $$("[data-add]", el).forEach(x => x.onclick = () => HER.editEntry(x.dataset.add).then(() => Panes.refresh()));
  draw();
};
