// Toolbar menu: the Ready queue (kits built by scripts/build_kits.py), best fit first, plus Pause/Resume and Debrief.
// Skip, Pause/Resume and Debrief go to the local helper (extension/native, set up once with
// scripts/setup_fill.py), which updates the tracker on this laptop at once. Without the helper, Skip and Pause open the
// same action in your Rolewise Inbox page (one tap there; the next run applies it).
const list = document.getElementById("list");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const getDone = () => new Promise(r => chrome.storage.local.get({ submitted: [] }, d => r(d.submitted)));
const native = payload => new Promise(r => chrome.runtime.sendMessage({ type: "rolewise-native", payload }, res => r(res || {})));
const status = () => fetch(chrome.runtime.getURL("kits/status.json")).then(r => r.json()).catch(() => ({}));
const split = label => { const [co, ...rest] = String(label).split(" · "); return [co, rest.join(" · ")]; };
// Only jobs that need a different route get a tag; the hover text says how.
const TAGS = {
  "easy-apply": ["Easy Apply", "Opens on LinkedIn and fills every step by itself; you click Submit application"],
  "company-site": ["Company site", "Click Apply on LinkedIn; on the company's form click Fill page"],
  "linkedin": ["LinkedIn", "If LinkedIn shows Easy Apply, use it; otherwise apply on the company site with Fill page"],
};

const GROUP_ORDER = ["Dubai / UAE", "Remote", "Europe", "India", "US", "Other"];   // Remote: workable from Dubai

// "New" for postings from the last 3 days (apply today), else the age in days.
const ageChip = k => k.age == null ? "" : k.urgency === "new"
  ? `<span class="age new" title="Posted ${k.age ? k.age + (k.age > 1 ? " days" : " day") + " ago" : "today"}: early applications get read first">New</span>`
  : `<span class="age${k.urgency === "old" ? " old" : ""}" title="${k.posted ? "Posted" : "Found"} ${k.age} days ago">${k.age}d</span>`;

// Opens the Rolewise Inbox on the action ("#skip-<job>", "#pause"); returns false when there is no inbox yet.
const openInbox = (st, hash) => {
  if (!st.inbox_url) return false;
  chrome.tabs.create({ url: `${st.inbox_url}#${hash}` });
  return true;
};

async function renderPause(st) {
  let asked = await new Promise(r => chrome.storage.local.get({ pauseAsked: "" }, d => r(d.pauseAsked)));
  if (asked && st.paused === (asked === "PAUSE")) { asked = ""; chrome.storage.local.remove("pauseAsked"); }  // caught up
  const btn = document.getElementById("pause");
  if (!st.email) return;
  const paused = asked ? asked === "PAUSE" : st.paused;
  btn.hidden = false;
  btn.textContent = paused ? "Resume" : "Pause";
  btn.title = paused ? "Start the daily runs again" : "Stop new jobs and briefings until you resume";
  if (paused) {
    const until = st.paused_until ? ` until ${st.paused_until}` : "";
    list.insertAdjacentHTML("afterbegin", `<div class="paused"><b>Paused${esc(until)}.</b> Replies are still recorded.</div>`);
  }
  btn.onclick = async () => {
    const verb = paused ? "RESUME" : "PAUSE";
    const res = await native({ action: verb.toLowerCase() });
    if (!res.ok) openInbox(st, verb.toLowerCase());
    chrome.storage.local.set({ pauseAsked: verb }, render);
  };
}

function renderInterviews(st) {
  if (!(st.interviews || []).length) return;
  list.insertAdjacentHTML("beforeend", `<h2>Interviews</h2>` + st.interviews.map(i => {
    const [co, role] = split(i.label);
    return `<div class="iv"><div class="row"><div class="job"><div class="co">${esc(co)}</div><div class="role">${esc(role)}</div></div>` +
      (i.debriefed ? `<span class="done-tag" title="Debrief saved">✓ Debriefed</span>` +
        `<button class="act quiet" data-id="${esc(i.id)}" title="Add notes from a later round">+</button>`
        : `<button class="act" data-id="${esc(i.id)}" title="Jot rough notes after the call">Debrief</button>`) + `</div></div>`;
  }).join(""));
  list.querySelectorAll(".iv .act").forEach(b => b.onclick = () => {
    const wrap = b.closest(".iv");
    if (wrap.querySelector(".deb")) return;
    wrap.insertAdjacentHTML("beforeend", `<div class="deb"><textarea rows="5" placeholder="Who you met, what they asked, ` +
      `what went well or badly, next steps"></textarea><button class="save">Save</button> <span class="msg"></span></div>`);
    const box = wrap.querySelector(".deb");
    box.querySelector("textarea").focus();
    box.querySelector(".save").onclick = async () => {
      const notes = box.querySelector("textarea").value.trim();
      if (!notes) return;
      const res = await native({ action: "debrief", id: b.dataset.id, notes });
      if (res.ok) box.innerHTML = `<span class="msg">Saved. The next run turns it into a full debrief.</span>`;
      else {   // no local helper: keep the notes on the clipboard for a /debrief session
        try { await navigator.clipboard.writeText(notes); } catch (e) {}
        box.innerHTML = `<span class="msg">Notes copied. Paste them into a Rolewise session: /debrief ${esc(b.dataset.id)}</span>`;
      }
    };
  });
}

async function render() {
  const [index, done, st] = await Promise.all([
    fetch(chrome.runtime.getURL("kits/index.json")).then(r => r.json()), getDone(), status()]);
  // Apply early: a posting from the last 3 days counts as +8 fit, this week's +4, so fresh good jobs lead.
  const BOOST = { new: 8, week: 4 };
  const rank = k => (k.fit || 0) + (BOOST[k.urgency] || 0);
  const ready = index.filter(k => k.status === "ready" && k.urls.length && !done.includes(k.id))
    .sort((a, b) => rank(b) - rank(a));
  const coming = index.filter(k => k.status === "preparing").length;
  const row = (k, detail) => {
    const [co, role] = split(k.label);
    const tag = TAGS[k.mode];
    const pay = k.salary_eur ? `~€${Math.round(k.salary_eur / 1000)}k/yr` : "";
    const fitHint = ["Fit score", k.location, pay].filter(Boolean).join(" · ");
    // "Today" rows carry what you need to decide without opening the job: where, pay, and why it fits.
    const meta = detail ? [k.location, pay].filter(Boolean).join(" · ") : "";
    return `<div class="row"><div class="job" data-url="${esc(k.urls[0])}" title="${esc(k.why || k.location || "Open the form; it fills itself")}">` +
      `<div class="co">${esc(co)}${tag ? `<span class="tag" title="${esc(tag[1])}">${tag[0]}</span>` : ""}</div>` +
      `<div class="role">${esc(role)}</div>` +
      (meta ? `<div class="meta">${esc(meta)}</div>` : "") +
      (detail && k.why ? `<div class="why">${esc(k.why)}</div>` : "") + `</div>` +
      ageChip(k) +
      (k.fit ? `<span class="fit" title="${esc(fitHint)}">${k.fit}</span>` : "") +
      `<button class="x" data-id="${esc(k.id)}" title="Skip this job">✕</button></div>`;
  };
  // "Today": the best few (fit + freshness, same order as the Rolewise Inbox on your phone), with the details to
  // decide at a glance. The rest fold away, grouped by location in the order you prefer them.
  const todayN = st.queue_today || 12;
  const today = ready.slice(0, todayN), rest = ready.slice(todayN);
  const groups = [...new Set(GROUP_ORDER.concat(rest.map(k => k.group || "Other")))]
    .map(g => [g, rest.filter(k => (k.group || "Other") === g)]).filter(([, ks]) => ks.length);
  let html = ready.length
    ? `<h2>Today · ${today.length} of ${ready.length}</h2>` + today.map(k => row(k, true)).join("")
    : `<h2>Ready to submit</h2><p class="note">Nothing ready. New jobs arrive with the morning run.</p>`;
  if (rest.length) html += `<details class="more"><summary>More ready · ${rest.length}</summary>` +
    groups.map(([g, ks]) => `<h2>${esc(g)} · ${ks.length}</h2>` + ks.map(k => row(k, false)).join("")).join("") + `</details>`;
  if (coming) html += `<p class="note">${coming} more being prepared</p>`;
  list.innerHTML = html;
  list.querySelectorAll(".job[data-url]").forEach(a => a.onclick = () => chrome.tabs.create({ url: a.dataset.url + "#rolewise-fill" }));
  list.querySelectorAll("button.x").forEach(b => b.onclick = async () => {
    const id = b.dataset.id;
    b.closest(".row").style.opacity = ".4";
    const res = await native({ action: "skip", id });
    if (!res.ok) openInbox(st, `skip-${id}`);
    const d = await getDone();
    chrome.storage.local.set({ submitted: d.concat(id) }, render);
  });
  renderInterviews(st);
  await renderPause(st);
}

document.getElementById("fillpage").onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  const res = await new Promise(r => chrome.runtime.sendMessage({ type: "rolewise-fill-tab", tabId: tab.id }, r));
  if (res && res.ok) window.close();
  else list.insertAdjacentHTML("afterbegin", `<p class="note">Open an application form first, then click Fill page.</p>`);
};

// Opening the menu fetches what the cloud run prepared and rebuilds the job packs (via the local helper), so the
// queue is current without waiting for the laptop's idle run. At most every 2 minutes.
async function refresh() {
  const { lastSync = 0 } = await new Promise(r => chrome.storage.local.get({ lastSync: 0 }, r));
  if (Date.now() - lastSync < 120000) return;
  chrome.storage.local.set({ lastSync: Date.now() });
  list.insertAdjacentHTML("afterbegin", `<p class="note" id="syncing">Refreshing…</p>`);
  const res = await native({ action: "sync" });
  document.getElementById("syncing")?.remove();
  if (res.ok) await render();
}

render().then(refresh).catch(() => {
  list.innerHTML = `<p class="note">No jobs yet. They appear after the laptop's daily run.</p>`;
  refresh();
});
