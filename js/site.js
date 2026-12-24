"use strict";
// The office's phone, WhatsApp, address and hours come from its panel (My store), so a change there is a change here.
// What is written in OFFICE is shown only while the panel has nothing for it.
const OFFICE = { chat: "", call: "", mail: "", place: "", hours: "" };

const all = (query, root = document) => [...root.querySelectorAll(query)];
const one = (id) => document.getElementById(id);
const show = (element, on) => { element.hidden = !on; };

/* ---------- menu ---------- */
const menu = one("menu");
one("menuButton").addEventListener("click", () => menu.showModal());
menu.addEventListener("click", (event) => { if (event.target.closest("a, #menuClose")) menu.close(); });
matchMedia("(min-width:960px)").addEventListener("change", (wide) => { if (wide.matches) menu.close(); });

/* ---------- ways to reach the office ---------- */
const digits = (phone) => phone.replace(/[^\d+]/g, "");
const links = {
  chat: (value) => `https://wa.me/${digits(value).replace("+", "")}`,
  call: (value) => `tel:${digits(value)}`,
  mail: (value) => `mailto:${value}`,
  place: (value) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`,
};
const shown = { chat: (value) => `+${digits(value).replace("+", "")}` };

function showWays(ways) {
  for (const [way, value] of Object.entries(ways)) {
    for (const element of all(`[data-way="${way}"]`)) {
      if (value && links[way]) element.href = links[way](value);
      show(element.closest("li") ?? element, Boolean(value));
    }
    for (const element of all(`[data-text="${way}"]`)) element.textContent = value ? (shown[way] ?? String)(value) : "";
  }
  show(one("ways"), Object.values(ways).some(Boolean));
}
showWays(OFFICE);

/* ---------- what the panel knows ---------- */
let store;
function findStore() {
  store ??= fetch("/api/v1/site").then((answer) => {
    if (!answer.ok) throw new Error(`site ${answer.status}`);
    return answer.json();
  }).then((site) => `/api/v1/s/${encodeURIComponent(site.storeSlug)}`);
  store.catch(() => { store = undefined; });
  return store;
}

findStore().then((base) => fetch(base)).then((answer) => (answer.ok ? answer.json() : null)).then((card) => {
  if (!card) return;
  const profile = card.profile ?? {};
  showWays({
    chat: card.whatsApp || OFFICE.chat,
    call: profile.contactPhone || OFFICE.call,
    mail: OFFICE.mail,
    // The profile keeps the governorate as a code; its name is in the place.
    place: [...new Set([profile.address, profile.city || card.place?.nameAr, card.place?.governorateNameAr])].filter(Boolean).join("، ") || OFFICE.place,
    hours: profile.hours || OFFICE.hours,
  });
  // A greeting or a day's card the office planned in its calendar.
  const day = card.theme?.announcement;
  if (day?.title) {
    one("today").textContent = day.body ? `${day.title}. ${day.body}` : day.title;
    show(one("today"), true);
  }
}).catch(() => { /* the page is whole without it */ });

/* ---------- the bar under the thumb ---------- */
const bar = one("bar");
document.body.classList.add("has-bar");
const inView = new Set();
const watch = new IntersectionObserver((seen) => {
  for (const { target, isIntersecting } of seen) inView[isIntersecting ? "add" : "delete"](target);
  bar.classList.toggle("away", inView.size > 0);
}, { rootMargin: "0px 0px -72px 0px" });
watch.observe(one("actions"));
watch.observe(document.querySelector(".sheet"));

/* ---------- the form ---------- */
const form = one("form");
const fields = ["name", "phone", "email", "message"];
const DRAFT = "office.draft";
let key = null;

const read = () => ({ subject: "", ...Object.fromEntries(new FormData(form)) });
const newKey = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const keep = (work) => { try { return work(sessionStorage); } catch { return null; } };

// A phone may drop the page while its owner looks for a number elsewhere: what was typed comes back, on this phone only.
const draft = keep((box) => JSON.parse(box.getItem(DRAFT)));
if (draft) {
  for (const id of fields) one(id).value = draft[id] ?? "";
  for (const choice of form.elements.subject) choice.checked = Boolean(draft.subject) && choice.value === draft.subject;
}

function choose(subject) {
  for (const choice of form.elements.subject) choice.checked = choice.value === subject;
  changed();
}
function changed() {
  key = null;
  show(one("failed"), false);
  keep((box) => box.setItem(DRAFT, JSON.stringify({ ...read(), leaveEmpty: undefined })));
}
form.addEventListener("input", (event) => {
  if (event.target.id && fields.includes(event.target.id)) complain(event.target.id, "");
  changed();
});
for (const link of all("[data-service]")) link.addEventListener("click", () => choose(link.dataset.service));

function complain(id, words) {
  const field = one(id), error = one(`${id}Error`);
  error.textContent = words;
  show(error, Boolean(words));
  if (words) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
}

function check(values) {
  const phone = values.phone.trim(), email = values.email.trim();
  const count = (phone.match(/[\d٠-٩۰-۹]/g) ?? []).length;
  const wrong = {
    name: values.name.trim().length < 2 ? "اكتب اسمك." : "",
    phone: !phone && !email ? "اكتب رقم جوالك أو بريدك لنرد عليك." : phone && (count < 7 || count > 15) ? "راجع رقم الجوال، فهو ناقص أو زائد." : "",
    email: email && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email) ? "راجع البريد، مثاله name@example.com" : "",
    message: values.message.trim() ? "" : "اكتب ما تحتاجه، ولو بسطر واحد.",
  };
  for (const [id, words] of Object.entries(wrong)) complain(id, words);
  return fields.find((id) => wrong[id]);
}

const arabic = (text) => { try { text = JSON.parse(text); } catch { /* plain text */ } return /AR:\s*([^]+)$/.exec(String(text))?.[1].trim(); };

function fail(words, values) {
  one("failedText").textContent = `${words} كلامك باقٍ في النموذج.`;
  const lines = [values.subject, values.message, values.name].map((line) => line?.trim()).filter(Boolean).join("\n");
  for (const link of all("[data-with-message]")) if (link.href) link.href = `${link.href.split("?")[0]}?text=${encodeURIComponent(lines)}`;
  show(one("failed"), true);
  one("failed").scrollIntoView({ block: "nearest" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const send = one("send");
  if (send.disabled) return;
  const values = read();
  const wrong = check(values);
  if (wrong) { one(wrong).focus(); return; }
  show(one("failed"), false);
  send.disabled = true;
  send.textContent = "يُرسل…";
  key ??= newKey();                       // the same filled form is one request, however many times it is sent
  try {
    const answer = await fetch(`${await findStore()}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(values),
      signal: AbortSignal.timeout?.(20000),
    });
    if (answer.ok) {
      one("reference").textContent = `#${(await answer.json()).reference}`;
      one("replyTo").textContent = values.phone.trim() || values.email.trim();
      form.reset();
      key = null;
      keep((box) => box.removeItem(DRAFT));
      show(form, false);
      show(one("sent"), true);
      one("sent").focus({ preventScroll: true });
      one("sent").scrollIntoView({ block: "center" });
    } else if (answer.status === 429) fail("وصلتنا رسائل كثيرة الآن، فحاول بعد قليل.", values);
    else fail((answer.status < 500 && arabic(await answer.text())) || "لم نستطع استلام طلبك الآن.", values);
  } catch {
    fail(navigator.onLine === false ? "لا يوجد اتصال بالإنترنت، فلم يُرسل طلبك." : "تعذّر الإرسال، فحاول مرة أخرى.", values);
  } finally {
    send.disabled = false;
    send.textContent = "أرسل الطلب";
  }
});

one("another").addEventListener("click", () => {
  show(one("sent"), false);
  show(form, true);
  one("name").focus();
});
