/* Original source collections. Listening review never creates a graded attempt. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let catalog = [], skill = new URLSearchParams(location.search).get("skill") || "co", current = null, items = [], index = 0, request = 0;
  const choices = new Map();
  const viewerUrl = (file, page = 1) => `pdf-viewer.html?file=${encodeURIComponent(file)}#page=${page}`;
  const status = (text) => { $("status").textContent = text; };
  const choiceKey = i => `${current.id}-${i}`;
  function updateQuestionGuide() {
    let count = 0;
    Array.from($("questions").children).forEach((button, i) => {
      const answered = choices.has(choiceKey(i));
      if (answered) count++;
      button.toggleAttribute("data-answered", answered);
      button.setAttribute("aria-current", String(i === index));
      button.setAttribute("aria-label", `Question ${i + 1}, ${answered ? "réponse choisie" : "sans réponse"}`);
    });
    const tally = `${count} / ${items.length}`;
    if ($("answer-count").textContent !== tally) $("answer-count").textContent = tally;
    $("answer-progress").max = items.length;
    $("answer-progress").value = count;
    $("next-unanswered").disabled = !items.some((_, i) => i !== index && !choices.has(choiceKey(i)));
  }
  function goToQuestion(i) {
    index = i;
    showQuestion();
    $("question-title").focus();
  }
  function showQuestion() {
    const it = items[index];
    $("audio").pause();
    $("question-title").textContent = `Question ${index + 1} sur ${items.length}`;
    updateQuestionGuide();
    $("document").src = viewerUrl(current.pdf, it.page);
    $("picture").hidden = !it.image;
    if (it.image) { $("picture").src = it.image; $("picture").alt = `Illustration de la question ${index + 1}`; }
    $("record-player").hidden = !it.audio;
    $("record-player").classList.remove("playing");
    if (it.audio) $("audio").src = it.audio;
    else $("audio").removeAttribute("src");
    $("missing").textContent = it.audio ? "" : "L’enregistrement de cette question manque dans les fichiers fournis.";
    $("choices").replaceChildren();
    it.options.forEach((text, k) => {
      const label = document.createElement("label"), input = document.createElement("input");
      input.type = "radio"; input.name = "answer"; input.checked = choices.get(choiceKey(index)) === k;
      input.addEventListener("change", () => {
        choices.set(choiceKey(index), k);
        updateQuestionGuide();
      });
      label.append(input, document.createTextNode(`${"ABCD"[k]}. ${text === "ABCD"[k] ? "" : text}`)); $("choices").append(label);
    });
    $("key").open = false;
    $("key").querySelector("p").textContent = Number.isInteger(it.answer) ? `Réponse ${"ABCD"[it.answer]}` : "Le corrigé fourni est absent ou ambigu pour cette question.";
    $("transcript").open = false;
    $("transcript").querySelector(".source-note").textContent = it.transcriptSource || "";
    $("transcript-original").hidden = !it.transcriptPage;
    if (it.transcriptPage) $("transcript-original").href = viewerUrl("exam-sources/papers/transcripts.pdf", it.transcriptPage);
    $("transcript").querySelector(".transcript").textContent = it.lines.map(line => line.text).join("\n\n") || "Aucune transcription vérifiée pour cet enregistrement. Le recueil complet est accessible ci-dessous.";
    $("previous").disabled = index === 0; $("next").disabled = index === items.length - 1;
  }
  async function openPaper(focusTitle = false) {
    const selected = catalog.find(e => e.id === $("paper").value);
    if (!selected) return;
    if (selected === current && !$("content").hidden) {
      if (focusTitle) $("title").focus();
      return;
    }
    const token = ++request;
    $("audio").pause(); $("content").hidden = true;
    current = selected;
    status("Ouverture du sujet…");
    try {
      items = [];
      if (current.file) {
        const response = await fetch(current.file);
        if (!response.ok) throw new Error("load_failed");
        const data = await response.json();
        if (token !== request) return;
        items = data;
      }
      if (token !== request) return;
      $("title").textContent = current.title; $("original").href = viewerUrl(current.pdf);
      $("listening").hidden = current.skill !== "co";
      if (items.length) {
        index = 0; $("questions").replaceChildren();
        items.forEach((it, i) => {
          const b = document.createElement("button"); b.textContent = i + 1;
          b.addEventListener("click", () => goToQuestion(i)); $("questions").append(b);
        });
        showQuestion();
      } else $("document").src = viewerUrl(current.pdf);
      $("content").hidden = false; status("");
      if (focusTitle) $("title").focus();
    } catch (_) { if (token === request) status("Impossible d’ouvrir le sujet. Choisis-le à nouveau pour réessayer."); }
  }
  function searchWords(text) {
    const plain = text.toLocaleLowerCase("fr").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
    return (plain.match(/\p{L}+|\d+/gu) || []).map(word => word.replace(/^0+(?=\d)/, ""));
  }
  function filter() {
    const query = $("search").value.trim(), terms = searchWords(query);
    const papers = catalog.filter(paper => {
      if (paper.skill !== skill) return false;
      const words = searchWords(paper.title);
      return terms.every(term => words.some(word => {
        if (!/^\d+$/.test(term)) return word.includes(term);
        return word.length === 4 ? word.startsWith(term) : word === term;
      }));
    });
    const picker = $("paper");
    picker.replaceChildren(...papers.map(paper => new Option(paper.title, paper.id)));
    if (papers.includes(current)) picker.value = current.id;
    picker.disabled = $("open-paper").disabled = papers.length === 0;
    $("clear-search").hidden = !query;
    const ending = papers.length > 1 ? "s" : "";
    $("collection-count").textContent = papers.length
      ? `${papers.length} sujet${ending} ${query ? "trouvé" : "disponible"}${ending}`
      : "Aucun sujet trouvé.";
  }
  function showCollection() {
    document.querySelectorAll("[data-skill]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.skill === skill)));
    filter();
    openPaper();
  }
  document.querySelectorAll("[data-skill]").forEach(b => b.addEventListener("click", () => { skill = b.dataset.skill; $("search").value = ""; history.replaceState(null, "", `?skill=${skill}`); showCollection(); }));
  $("search").addEventListener("input", filter);
  $("paper").addEventListener("change", () => openPaper());
  $("paper-picker").addEventListener("submit", event => { event.preventDefault(); openPaper(true); });
  $("clear-search").addEventListener("click", () => { $("search").value = ""; filter(); $("search").focus(); });
  $("next-unanswered").addEventListener("click", () => {
    for (let step = 1; step < items.length; step++) {
      const i = (index + step) % items.length;
      if (!choices.has(choiceKey(i))) { goToQuestion(i); return; }
    }
  });
  $("previous").addEventListener("click", () => { if (index > 0) { index--; showQuestion(); } });
  $("next").addEventListener("click", () => { if (index < items.length - 1) { index++; showQuestion(); } });
  // The record follows native playback, including pauses caused by buffering or a source change.
  const audio = $("audio"), player = $("record-player");
  for (const type of ["playing", "pause", "ended", "waiting", "seeking", "seeked", "emptied", "error"]) {
    audio.addEventListener(type, () => {
      const running = (type === "playing" || type === "seeked") && !audio.paused && !audio.ended && audio.readyState >= 3;
      player.classList.toggle("playing", running);
    });
  }
  $("audio").addEventListener("error", () => { $("missing").textContent = "Impossible de lire cet enregistrement. Recharge le sujet pour réessayer."; });
  fetch("exam-sources/catalog.json").then(r => { if (!r.ok) throw new Error("catalog_failed"); return r.json(); }).then(data => { catalog = data; if (!["co","eo","ee"].includes(skill)) skill = "co"; showCollection(); }).catch(() => status("Impossible de charger les annales. Recharge la page pour réessayer."));
}());
