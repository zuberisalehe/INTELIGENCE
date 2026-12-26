import { FIREBASE_CONFIG, resolveApiBaseUrl } from "./config.js";

const API_BASE_URL = resolveApiBaseUrl();
const LOCAL_HISTORY_KEY = "smart_crop_advisor_history_v1";
const LOCAL_REGION_KEY = "smart_crop_advisor_last_eneo";
const LANGUAGE_KEY = "smart_crop_advisor_language_v1";
const MIN_SYMPTOMS = 10;
const MAX_SYMPTOMS = 1000;
const REQUEST_TIMEOUT_MS = 65000; // Covers Render Free cold wake-up + Groq inference
const COPY = {
  sw: {
    language: "Lugha", subtitle: "Mshauri wa haraka wa dalili za mazao (Kiswahili)",
    formTitle: "Elezea Hali ya Zao Lako", helper: "Chagua zao, andika eneo lako, kisha elezea dalili unazoziona shambani ili upate mwongozo wa awali.",
    cropLabel: "1. Chagua au Andika Zao", otherCrop: "+ Zao Lingine", cropPlaceholder: "Mfano: Mahindi, Vitunguu, Kabichi...",
    regionLabel: "2. Eneo (Mkoa au Wilaya)", otherRegion: "+ Mkoa Mwingine", regionPlaceholder: "Mfano: Arusha, Moshi Vijijini, Lushoto...",
    symptomLabel: "3. Elezea Dalili Unazoziona", symptomHint: "Gusa dalili hapa chini kuongeza haraka, kisha ongeza maelezo zaidi ukipenda:",
    symptomOptions: ["+ Majani njano", "+ Madoa ya kahawia", "+ Mimea inanyauka", "+ Wadudu / Funza", "+ Kuoza shina/matunda"],
    symptomPlaceholder: "Mfano: Majani ya chini yanageuka njano na yana madoa ya kahawia tangu wiki iliyopita...",
    minHint: "Angalau herufi 10 zinahitajika", addChars: n => `Ongeza herufi ${n} zaidi`, tooMany: n => `Imepita kikomo kwa herufi ${n}`, enough: "✓ Maelezo yanatosha kutuma", count: n => `${n} / 1000`,
    invalidCrop: "Tafadhali chagua au andika jina la zao (angalau herufi 2).", invalidRegion: "Tafadhali andika eneo lako la mkoa au wilaya (angalau herufi 2).", invalidSymptoms: "Tafadhali elezea dalili kwa urefu wa kati ya herufi 10 na 1000.",
    submit: "Pata Ushauri Sasa", submitting: "Inatuma Ombi...", loading: "Tunachambua dalili za zao lako...", wait: "Tafadhali subiri sekunde chache.", waking: "Seva inaamka kutoka mapumziko...", wakingDetail: "Ombi la kwanza linaweza kuchukua sekunde 20–50. Tafadhali subiri kidogo.",
    apiError: "Imeshindikana Kupata Majibu", retry: "Jaribu Tena", timeout: "Mtandao au seva imechukua muda mrefu kujibu. Tafadhali bonyeza 'Jaribu Tena'.", network: "Tatizo la mtandao limetokea. Hakikisha una intaneti kisha jaribu tena.",
    preliminary: "Mwongozo wa Awali (Si kipimo cha maabara)", diagnosis: "1. Utambuzi wa Awali", steps: "2. Hatua za Kuchukua", warning: "⚠ Tahadhari Muhimu", copy: "Nakili Ushauri", newQuestion: "Uliza Swali Jingine", copied: "Ushauri umenakiliwa!", copyHelp: "Tumia kitufe cha kunakili cha simu yako.",
    quick: "Jibu la Haraka", fresh: "Ushauri Mpya", footer: "Smart Crop Advisor v2.0 • Mwongozo huu ni wa awali pekee. Daima thibitisha na Afisa Ugani wako kabla ya kutumia viuatilifu vikali.",
    symptomEnglish: ["Leaves are turning yellow", "Brown or black spots on leaves", "Plants are wilting", "Insects or worms", "Stem or fruit rot"],
  },
  en: {
    language: "Language", subtitle: "Quick crop symptom guidance in Swahili and English",
    formTitle: "Describe Your Crop", helper: "Choose a crop, enter your location, then describe the symptoms you see in the field for initial guidance.",
    cropLabel: "1. Choose or Enter a Crop", otherCrop: "+ Other Crop", cropPlaceholder: "Example: maize, onions, cabbage...",
    regionLabel: "2. Location (Region or District)", otherRegion: "+ Other Region", regionPlaceholder: "Example: Arusha, Moshi Rural, Lushoto...",
    symptomLabel: "3. Describe the Symptoms", symptomHint: "Tap a symptom below to add it, then include more details if you like:",
    symptomOptions: ["+ Yellow leaves", "+ Brown spots", "+ Wilting plants", "+ Insects / worms", "+ Stem or fruit rot"],
    symptomPlaceholder: "Example: Lower leaves have turned yellow with brown spots since last week...",
    minHint: "At least 10 characters are required", addChars: n => `Add ${n} more characters`, tooMany: n => `${n} characters over the limit`, enough: "✓ Description is ready to submit", count: n => `${n} / 1000`,
    invalidCrop: "Please choose or enter a crop name (at least 2 characters).", invalidRegion: "Please enter your region or district (at least 2 characters).", invalidSymptoms: "Please describe symptoms using 10 to 1000 characters.",
    submit: "Get Advice", submitting: "Sending request...", loading: "Analyzing your crop symptoms...", wait: "Please wait a few seconds.", waking: "The service is waking up...", wakingDetail: "The first request may take 20–50 seconds. Please wait.",
    apiError: "Could Not Get Advice", retry: "Try Again", timeout: "The network or service took too long. Please select 'Try Again'.", network: "A network problem occurred. Check your connection and try again.",
    preliminary: "Initial Guidance (Not a laboratory diagnosis)", diagnosis: "1. Initial Assessment", steps: "2. Recommended Actions", warning: "⚠ Important Caution", copy: "Copy Advice", newQuestion: "Ask Another Question", copied: "Advice copied!", copyHelp: "Use your device's copy button.",
    quick: "Quick Answer", fresh: "New Advice", footer: "Smart Crop Advisor v2.0 • This is initial guidance only. Always check with your local extension officer before using strong pesticides.",
    symptomEnglish: ["Leaves are turning yellow", "Brown or black spots on leaves", "Plants are wilting", "Insects or worms", "Stem or fruit rot"],
  },
};
let currentLanguage = "sw";
try {
  currentLanguage = localStorage.getItem(LANGUAGE_KEY) === "en" ? "en" : "sw";
} catch {
  // Keep Swahili as the default if browser storage is unavailable.
}

function languageText() {
  return COPY[currentLanguage];
}

const dom = {
  languageSelect: document.getElementById("language-select"),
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

function applyLanguage(language) {
  currentLanguage = language === "en" ? "en" : "sw";
  const t = languageText();
  document.documentElement.lang = currentLanguage;
  if (dom.languageSelect) dom.languageSelect.value = currentLanguage;
  const setText = (selector, value) => {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  };
  const setLabel = (id, value) => {
    const label = document.querySelector(`label[for="${id}"]`);
    if (label?.firstChild) label.firstChild.textContent = `${value} `;
  };

  setText(".language-label-text", t.language);
  setText(".brand-subtitle", t.subtitle);
  setText(".card-head h2", t.formTitle);
  setText(".card-head .helper-text", t.helper);
  setLabel("zao", t.cropLabel);
  setLabel("eneo", t.regionLabel);
  setLabel("dalili", t.symptomLabel);
  setText(".sub-hint", t.symptomHint);
  dom.cropChips.forEach((chip) => {
    if (chip.getAttribute("data-crop") === "__other__") chip.textContent = t.otherCrop;
  });
  dom.regionChips.forEach((chip) => {
    if (chip.getAttribute("data-region") === "__other__") chip.textContent = t.otherRegion;
  });
  dom.symptomChips.forEach((chip, index) => {
    chip.textContent = t.symptomOptions[index] || chip.textContent;
  });
  dom.zaoInput.placeholder = t.cropPlaceholder;
  dom.eneoInput.placeholder = t.regionPlaceholder;
  dom.daliliInput.placeholder = t.symptomPlaceholder;
  setText("#submit-btn-text", t.submit);
  setText("#loading-title", t.loading);
  setText("#loading-subtitle", t.wait);
  setText("#api-error-card h3", t.apiError);
  setText("#retry-btn", t.retry);
  setText(".badge-preliminary", t.preliminary);
  const answerHeadings = document.querySelectorAll(".answer-section h3");
  if (answerHeadings[0]) answerHeadings[0].textContent = t.diagnosis;
  if (answerHeadings[1]) answerHeadings[1].textContent = t.steps;
  setText(".warning-box h3", t.warning);
  setText("#copy-btn", t.copy);
  setText("#new-question-btn", t.newQuestion);
  setText("#copy-feedback", t.copied);
  const footer = document.querySelector(".app-footer p");
  if (footer) footer.textContent = t.footer;
  updateCharacterCounter();
}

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
  const t = languageText();
  const len = collapseSpaces(dom.daliliInput.value).length;
  dom.charCount.textContent = t.count(len);
  dom.charHint.classList.remove("valid", "invalid");

  if (len === 0) {
    dom.charHint.textContent = t.minHint;
  } else if (len < MIN_SYMPTOMS) {
    dom.charHint.textContent = t.addChars(MIN_SYMPTOMS - len);
    dom.charHint.classList.add("invalid");
  } else if (len > MAX_SYMPTOMS) {
    dom.charHint.textContent = t.tooMany(len - MAX_SYMPTOMS);
    dom.charHint.classList.add("invalid");
  } else {
    dom.charHint.textContent = t.enough;
    dom.charHint.classList.add("valid");
  }
}

function validateForm() {
  const t = languageText();
  const zao = collapseSpaces(dom.zaoInput.value);
  const eneo = collapseSpaces(dom.eneoInput.value);
  const dalili = collapseSpaces(dom.daliliInput.value);

  const errors = [];
  if (zao.length < 2 || zao.length > 60) {
    errors.push(t.invalidCrop);
  }
  if (eneo.length < 2 || eneo.length > 60) {
    errors.push(t.invalidRegion);
  }
  if (dalili.length < MIN_SYMPTOMS || dalili.length > MAX_SYMPTOMS) {
    errors.push(t.invalidSymptoms);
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
  const t = languageText();
  dom.submitBtn.disabled = isSubmitting;
  dom.submitBtnText.textContent = isSubmitting ? t.submitting : t.submit;
}

async function submitAdvisory(payload) {
  const t = languageText();
  lastValidPayload = payload;
  setSubmittingState(true);
  dom.apiErrorCard.classList.add("hidden");
  dom.answerCard.classList.add("hidden");
  dom.loadingCard.classList.remove("hidden");
  dom.loadingTitle.textContent = t.loading;
  dom.loadingSubtitle.textContent = t.wait;
  dom.loadingCard.scrollIntoView({ behavior: "smooth", block: "nearest" });

  // Show a wait hint for slower first requests.
  const coldStartNoticeTimer = setTimeout(() => {
    dom.loadingTitle.textContent = t.waking;
    dom.loadingSubtitle.textContent = t.wakingDetail;
  }, 4500);

  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}/advise`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, language: currentLanguage }),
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
    const sourceBadge = cacheStatus === "HIT" ? t.quick : t.fresh;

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
    dom.apiErrorMessage.textContent = isAbort ? t.timeout : err.message || t.network;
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
      const value = chip.getAttribute("data-region");
      if (value === "__other__") {
        dom.eneoInput.value = "";
        syncChipHighlight(dom.regionChips, "data-region", "");
        dom.eneoInput.focus();
      } else {
        dom.eneoInput.value = value;
        syncChipHighlight(dom.regionChips, "data-region", value);
      }
    });
  });

  dom.symptomChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const index = Array.from(dom.symptomChips).indexOf(chip);
      const phrase = currentLanguage === "en"
        ? COPY.en.symptomEnglish[index]
        : chip.getAttribute("data-symptom");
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

  dom.languageSelect?.addEventListener("change", () => {
    try {
      localStorage.setItem(LANGUAGE_KEY, dom.languageSelect.value);
    } catch {
      // The current page still changes language when storage is unavailable.
    }
    applyLanguage(dom.languageSelect.value);
  });

  dom.retryBtn.addEventListener("click", () => {
    if (lastValidPayload) {
      submitAdvisory(lastValidPayload);
    }
  });

  dom.copyBtn.addEventListener("click", async () => {
    if (!latestRenderedRecord) return;
    const t = languageText();
    const lines = [
      `Smart Crop Advisor — ${latestRenderedRecord.zao} (${latestRenderedRecord.eneo})`,
      "",
      `${currentLanguage === "en" ? "INITIAL ASSESSMENT" : "UTAMBUZI WA AWALI"}:\n${latestRenderedRecord.utambuzi_wa_awali}`,
      "",
      `${currentLanguage === "en" ? "RECOMMENDED ACTIONS" : "HATUA ZA KUCHUKUA"}:`,
      ...latestRenderedRecord.hatua_za_kuchukua.map((s, i) => `${i + 1}. ${s}`),
      "",
      `${currentLanguage === "en" ? "CAUTION" : "TAHADHARI"}:\n${latestRenderedRecord.tahadhari}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      dom.copyFeedback.classList.remove("hidden");
    } catch {
      dom.copyFeedback.textContent = t.copyHelp;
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
  applyLanguage(currentLanguage);
  updateCharacterCounter();
  warmUpBackend();
  await initHistoryBackend();
  await loadRecentHistory();
}

bootstrap();
