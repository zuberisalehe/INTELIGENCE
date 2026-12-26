import { FIREBASE_CONFIG, resolveApiBaseUrl } from "./config.js";

const API_BASE_URL = resolveApiBaseUrl();
const LOCAL_HISTORY_KEY = "smart_crop_advisor_history_v1";
const LOCAL_REGION_KEY = "smart_crop_advisor_last_eneo";
const MIN_SYMPTOMS = 10;
const MAX_SYMPTOMS = 1000;
const REQUEST_TIMEOUT_MS = 65000; // Covers Render Free cold wake-up + Groq inference

const dom = {
  form: document.getElementById("symptom-form"),
  zaoInput: document.getElementById("zao"),
  eneoInput: document.getElementById("eneo"),
  daliliInput: document.getElementById("dalili"),
  cropChips: document.querySelectorAll("#crop-chips .chip"),
  regionChips: document.querySelectorAll("#region-chips .chip"),
  symptomChips: document.querySelectorAll("#symptom-chips .chip"),
  charHint: document.getElementById("char-hint"),
  charCount: document.getElementById("char-count"),
  formError: document.getElementById("form-error"),
  submitBtn: document.getElementById("submit-btn"),
  submitBtnText: document.getElementById("submit-btn-text"),
  serverStatus: document.getElementById("server-status"),
  serverStatusText: document.getElementById("server-status-text"),
  loadingCard: document.getElementById("loading-card"),
  loadingTitle: document.getElementById("loading-title"),
  loadingSubtitle: document.getElementById("loading-subtitle"),
  apiErrorCard: document.getElementById("api-error-card"),
  apiErrorMessage: document.getElementById("api-error-message"),
  retryBtn: document.getElementById("retry-btn"),
  answerCard: document.getElementById("answer-card"),
  answerContext: document.getElementById("answer-context"),
  answerSourceBadge: document.getElementById("answer-source-badge"),
  ansUtambuzi: document.getElementById("ans-utambuzi"),
  ansHatua: document.getElementById("ans-hatua"),
  ansTahadhari: document.getElementById("ans-tahadhari"),
  copyBtn: document.getElementById("copy-btn"),
  copyFeedback: document.getElementById("copy-feedback"),
  newQuestionBtn: document.getElementById("new-question-btn"),
  historyList: document.getElementById("history-list"),
  historyModeBadge: document.getElementById("history-mode-badge"),
};

let firestoreCtx = null;
let lastValidPayload = null;
let latestRenderedRecord = null;
let serverWarmed = false;

function collapseSpaces(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function setServerBadge(state, message) {
  dom.serverStatus.classList.remove("status-checking", "status-ready", "status-waking");
  dom.serverStatus.classList.add(state);
  dom.serverStatusText.textContent = message;
}

async function warmUpBackend() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${API_BASE_URL}/health`, {
      method: "GET",
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      serverWarmed = true;
      setServerBadge("status-ready", "Seva iko tayari");
      return;
    }
  } catch {
    // Expected if Render Free container is waking up from 15-minute sleep.
  }
  setServerBadge("status-waking", "Seva inaamka...");
}

function isFirebaseConfigured(cfg) {
  return Boolean(
    cfg &&
      cfg.apiKey &&
      cfg.projectId &&
      !String(cfg.apiKey).startsWith("YOUR_") &&
      !String(cfg.projectId).startsWith("YOUR_")
  );
}

async function initHistoryBackend() {
  if (!isFirebaseConfigured(FIREBASE_CONFIG)) {
    dom.historyModeBadge.textContent = "Kifaa Chako";
    return;
  }

  try {
    const [{ initializeApp }, firestore] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js"),
    ]);
    const app = initializeApp(FIREBASE_CONFIG);
    const db = firestore.getFirestore(app);
    firestoreCtx = { db, ...firestore };
    dom.historyModeBadge.textContent = "Cloud Firestore";
  } catch (err) {
    console.warn("Firestore init fallback to localStorage:", err);
    dom.historyModeBadge.textContent = "Kifaa Chako";
  }
}

function readLocalHistory() {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(record) {
  const existing = readLocalHistory();
  const updated = [record, ...existing].slice(0, 10);
  try {
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors in private browsing.
  }
  return updated;
}

async function saveConsultation(record) {
  const localItem = {
    ...record,
    createdAtMs: Date.now(),
  };
  writeLocalHistory(localItem);

  if (!firestoreCtx) return;

  try {
    const { db, collection, addDoc, serverTimestamp } = firestoreCtx;
    await addDoc(collection(db, "consultations"), {
      zao: record.zao,
      eneo: record.eneo,
      dalili: record.dalili,
      utambuzi_wa_awali: record.utambuzi_wa_awali,
      hatua_za_kuchukua: record.hatua_za_kuchukua,
      tahadhari: record.tahadhari,
      created_at: serverTimestamp(),
    });
  } catch (err) {
    console.warn("Failed to write consultation to Firestore:", err);
  }
}

async function loadRecentHistory() {
  if (firestoreCtx) {
    try {
      const { db, collection, query, orderBy, limit, getDocs } = firestoreCtx;
      const q = query(
        collection(db, "consultations"),
        orderBy("created_at", "desc"),
        limit(10)
      );
      const snap = await getDocs(q);
      const items = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const ts = data.created_at?.toMillis ? data.created_at.toMillis() : Date.now();
        items.push({
          zao: data.zao,
          eneo: data.eneo,
          dalili: data.dalili,
          utambuzi_wa_awali: data.utambuzi_wa_awali,
          hatua_za_kuchukua: Array.isArray(data.hatua_za_kuchukua)
            ? data.hatua_za_kuchukua
            : [],
          tahadhari: data.tahadhari,
          createdAtMs: ts,
        });
      });
      renderHistory(items);
      return;
    } catch (err) {
      console.warn("Firestore read failed, falling back to local history:", err);
    }
  }
  renderHistory(readLocalHistory());
}

function formatShortTime(ms) {
  if (!ms) return "";
  try {
    return new Intl.DateTimeFormat("sw-TZ", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

function renderHistory(items) {
  dom.historyList.innerHTML = "";
  if (!items || items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-history";
    empty.textContent = "Bado hakuna ushauri uliohifadhiwa.";
    dom.historyList.appendChild(empty);
    return;
  }

  items.slice(0, 10).forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "history-item";

    const meta = document.createElement("div");
    meta.className = "history-meta";

    const title = document.createElement("span");
    title.textContent = `${item.zao} • ${item.eneo}`;

    const timeEl = document.createElement("span");
    timeEl.className = "history-time";
    timeEl.textContent = formatShortTime(item.createdAtMs);

    meta.append(title, timeEl);

    const preview = document.createElement("p");
    preview.className = "history-symptoms";
    preview.textContent = item.dalili;

    btn.append(meta, preview);
    btn.addEventListener("click", () => {
      renderAdvisory(item, "Kutoka Historia");
      dom.answerCard.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    dom.historyList.appendChild(btn);
  });
}

function syncChipHighlight(chips, attribute, currentValue) {
  const normalized = collapseSpaces(currentValue).toLowerCase();
  chips.forEach((chip) => {
    const chipValue = chip.getAttribute(attribute);
    const matches = chipValue && chipValue !== "__other__" && chipValue.toLowerCase() === normalized;
    chip.classList.toggle("active", Boolean(matches));
  });
}

function updateCharacterCounter() {
  const len = collapseSpaces(dom.daliliInput.value).length;
  dom.charCount.textContent = `${len} / ${MAX_SYMPTOMS}`;
  dom.charHint.classList.remove("valid", "invalid");

  if (len === 0) {
    dom.charHint.textContent = "Angalau herufi 10 zinahitajika";
  } else if (len < MIN_SYMPTOMS) {
    dom.charHint.textContent = `Ongeza herufi ${MIN_SYMPTOMS - len} zaidi`;
    dom.charHint.classList.add("invalid");
  } else if (len > MAX_SYMPTOMS) {
    dom.charHint.textContent = `Imepita kikomo kwa herufi ${len - MAX_SYMPTOMS}`;
    dom.charHint.classList.add("invalid");
  } else {
    dom.charHint.textContent = "✓ Maelezo yanatosha kutuma";
    dom.charHint.classList.add("valid");
  }
}

function validateForm() {
  const zao = collapseSpaces(dom.zaoInput.value);
  const eneo = collapseSpaces(dom.eneoInput.value);
  const dalili = collapseSpaces(dom.daliliInput.value);

  const errors = [];
  if (zao.length < 2 || zao.length > 60) {
    errors.push("Tafadhali chagua au andika jina la zao (angalau herufi 2).");
  }
  if (eneo.length < 2 || eneo.length > 60) {
    errors.push("Tafadhali andika eneo lako la mkoa au wilaya (angalau herufi 2).");
  }
  if (dalili.length < MIN_SYMPTOMS || dalili.length > MAX_SYMPTOMS) {
    errors.push(
      `Tafadhali elezea dalili kwa urefu wa kati ya herufi ${MIN_SYMPTOMS} na ${MAX_SYMPTOMS}.`
    );
  }

  if (errors.length > 0) {
    dom.formError.textContent = errors.join(" ");
    dom.formError.classList.remove("hidden");
    return null;
  }

  dom.formError.classList.add("hidden");
  return { zao, eneo, dalili };
}

function renderAdvisory(record, sourceLabel = "") {
  latestRenderedRecord = record;
  dom.apiErrorCard.classList.add("hidden");
  dom.answerCard.classList.remove("hidden");
  dom.copyFeedback.classList.add("hidden");

  dom.answerContext.textContent = `${record.zao} — ${record.eneo}`;
  if (sourceLabel) {
    dom.answerSourceBadge.textContent = sourceLabel;
    dom.answerSourceBadge.classList.remove("hidden");
  } else {
    dom.answerSourceBadge.classList.add("hidden");
  }

  dom.ansUtambuzi.textContent = record.utambuzi_wa_awali;
  dom.ansTahadhari.textContent = record.tahadhari;

  dom.ansHatua.innerHTML = "";
  record.hatua_za_kuchukua.forEach((step, idx) => {
    const li = document.createElement("li");
    li.className = "action-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = `step-check-${idx}`;
    checkbox.addEventListener("change", () => {
      li.classList.toggle("checked", checkbox.checked);
    });

    const text = document.createElement("span");
    text.textContent = `${idx + 1}. ${step}`;

    li.append(checkbox, text);
    dom.ansHatua.appendChild(li);
  });
}

function setSubmittingState(isSubmitting) {
  dom.submitBtn.disabled = isSubmitting;
  dom.submitBtnText.textContent = isSubmitting
    ? "Inatuma Ombi..."
    : "Pata Ushauri Sasa";
}

async function submitAdvisory(payload) {
  lastValidPayload = payload;
  setSubmittingState(true);
  dom.apiErrorCard.classList.add("hidden");
  dom.answerCard.classList.add("hidden");
  dom.loadingCard.classList.remove("hidden");
  dom.loadingTitle.textContent = "Tunachambua dalili za zao lako...";
  dom.loadingSubtitle.textContent = "Tafadhali subiri sekunde chache.";
  dom.loadingCard.scrollIntoView({ behavior: "smooth", block: "nearest" });

  // Reassure farmer if Render Free container is waking up from sleep.
  const coldStartNoticeTimer = setTimeout(() => {
    dom.loadingTitle.textContent = "Seva inaamka kutoka mapumziko...";
    dom.loadingSubtitle.textContent =
      "Ombi la kwanza linaweza kuchukua sekunde 20–50. Tafadhali subiri kidogo.";
  }, 4500);

  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}/advise`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data.detail || "Seva imeshindwa kuchakata ombi lako. Tafadhali jaribu tena."
      );
    }

    serverWarmed = true;
    setServerBadge("status-ready", "Seva iko tayari");

    try {
      localStorage.setItem(LOCAL_REGION_KEY, payload.eneo);
    } catch {
      // Ignore storage failures.
    }

    const cacheStatus = res.headers.get("X-Cache");
    const sourceBadge = cacheStatus === "HIT" ? "Jibu la Haraka" : "Ushauri Mpya";

    const fullRecord = {
      ...payload,
      utambuzi_wa_awali: data.utambuzi_wa_awali,
      hatua_za_kuchukua: data.hatua_za_kuchukua,
      tahadhari: data.tahadhari,
    };

    renderAdvisory(fullRecord, sourceBadge);
    dom.answerCard.scrollIntoView({ behavior: "smooth", block: "start" });

    await saveConsultation(fullRecord);
    await loadRecentHistory();
  } catch (err) {
    const isAbort = err && err.name === "AbortError";
    dom.apiErrorMessage.textContent = isAbort
      ? "Mtandao au seva imechukua muda mrefu kujibu. Tafadhali bonyeza 'Jaribu Tena'."
      : err.message || "Tatizo la mtandao limetokea. Hakikisha una intaneti kisha jaribu tena.";
    dom.apiErrorCard.classList.remove("hidden");
  } finally {
    clearTimeout(coldStartNoticeTimer);
    clearTimeout(abortTimer);
    dom.loadingCard.classList.add("hidden");
    setSubmittingState(false);
  }
}

function bindEvents() {
  dom.cropChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const value = chip.getAttribute("data-crop");
      if (value === "__other__") {
        dom.zaoInput.value = "";
        syncChipHighlight(dom.cropChips, "data-crop", "");
        dom.zaoInput.focus();
      } else {
        dom.zaoInput.value = value;
        syncChipHighlight(dom.cropChips, "data-crop", value);
      }
      if (!serverWarmed) warmUpBackend();
    });
  });

  dom.regionChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const value = chip.getAttribute("data-region"); if (value === "__other__") { dom.eneoInput.value = ""; syncChipHighlight(dom.regionChips, "data-region", ""); dom.eneoInput.focus(); return; }
      dom.eneoInput.value = value;
      syncChipHighlight(dom.regionChips, "data-region", value);
    });
  });

  dom.symptomChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const phrase = chip.getAttribute("data-symptom");
      const current = collapseSpaces(dom.daliliInput.value);
      if (!current.toLowerCase().includes(phrase.toLowerCase())) {
        dom.daliliInput.value = current ? `${current}. ${phrase}.` : `${phrase}.`;
        updateCharacterCounter();
      }
      dom.daliliInput.focus();
    });
  });

  dom.zaoInput.addEventListener("input", () => {
    syncChipHighlight(dom.cropChips, "data-crop", dom.zaoInput.value);
  });

  dom.eneoInput.addEventListener("input", () => {
    syncChipHighlight(dom.regionChips, "data-region", dom.eneoInput.value);
  });

  dom.daliliInput.addEventListener("input", updateCharacterCounter);

  dom.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const payload = validateForm();
    if (payload) {
      submitAdvisory(payload);
    }
  });

  dom.retryBtn.addEventListener("click", () => {
    if (lastValidPayload) {
      submitAdvisory(lastValidPayload);
    }
  });

  dom.copyBtn.addEventListener("click", async () => {
    if (!latestRenderedRecord) return;
    const lines = [
      `Smart Crop Advisor — ${latestRenderedRecord.zao} (${latestRenderedRecord.eneo})`,
      "",
      `UTAMBUZI WA AWALI:\n${latestRenderedRecord.utambuzi_wa_awali}`,
      "",
      "HATUA ZA KUCHUKUA:",
      ...latestRenderedRecord.hatua_za_kuchukua.map((s, i) => `${i + 1}. ${s}`),
      "",
      `TAHADHARI:\n${latestRenderedRecord.tahadhari}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      dom.copyFeedback.classList.remove("hidden");
    } catch {
      dom.copyFeedback.textContent = "Tumia kitufe cha kunakili cha simu yako.";
      dom.copyFeedback.classList.remove("hidden");
    }
  });

  dom.newQuestionBtn.addEventListener("click", () => {
    dom.daliliInput.value = "";
    updateCharacterCounter();
    dom.formError.classList.add("hidden");
    dom.form.scrollIntoView({ behavior: "smooth", block: "start" });
    dom.daliliInput.focus();
  });
}

async function bootstrap() {
  try {
    const savedRegion = localStorage.getItem(LOCAL_REGION_KEY);
    if (savedRegion && !dom.eneoInput.value) {
      dom.eneoInput.value = savedRegion;
      syncChipHighlight(dom.regionChips, "data-region", savedRegion);
    }
  } catch {
    // Ignore storage issues.
  }

  bindEvents();
  updateCharacterCounter();
  warmUpBackend();
  await initHistoryBackend();
  await loadRecentHistory();
}

bootstrap();
