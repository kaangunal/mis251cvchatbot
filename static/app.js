/* CV page: draws the CV from /api/cv and runs the résumé assistant (/api/chat). */
(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const cvRoot = byId("cv");
  const messages = byId("messages");
  const composer = byId("composer");
  const input = byId("question");
  const sendButton = byId("send");
  const openButton = byId("assistant-open");
  const closeButton = byId("assistant-close");
  const narrow = window.matchMedia("(max-width: 60rem)");

  const state = { history: [], busy: false, suggestions: null };

  /* Small DOM helper. Everything is built with textContent, never innerHTML,
     so nothing in the CV data or in a model answer can inject markup. */
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children.flat(Infinity)) {
      if (child === undefined || child === null || child === false || child === "") continue;
      node.append(child);
    }
    return node;
  }

  const firstName = (cv) => String((cv && cv.name) || "").trim().split(/\s+/)[0] || "";
  const period = (start, end) => [start, end].filter(Boolean).join(" – ");
  const list = (value) => (Array.isArray(value) ? value : []);

  /* ---------------------------------------------------------------- CV */

  function section(id, title, ...content) {
    return el("section", { class: "cv-section", "aria-labelledby": id }, el("h2", { id, text: title }), content);
  }

  function renderCV(cv) {
    cvRoot.textContent = "";
    if (cv.name) document.title = `${cv.name}, CV and résumé assistant`;

    // One highlighter colour per kind of work, in the order cv.json lists them.
    const categories = cv.categories && typeof cv.categories === "object" ? cv.categories : {};
    const tones = {};
    Object.keys(categories).forEach((key, index) => { tones[key] = `tone-${(index % 3) + 1}`; });
    let markCount = 0;
    const highlight = (text, category) => {
      const mark = el("mark", { class: tones[category] || "", text });
      mark.style.setProperty("--i", String(markCount++));
      const label = categories[category];
      return label ? [mark, el("span", { class: "visually-hidden", text: ` (${label})` })] : [mark];
    };

    // Name, summary, contact
    const contact = el("p", { class: "contact" });
    if (cv.email) contact.append(el("a", { href: `mailto:${cv.email}`, text: cv.email }));
    if (cv.phone) contact.append(el("a", { href: `tel:${String(cv.phone).replace(/[^+\d]/g, "")}`, text: cv.phone }));
    for (const link of list(cv.links)) {
      if (link && /^https?:\/\//i.test(link.url || "")) {
        contact.append(el("a", { href: link.url, rel: "noopener", text: link.label || link.url }));
      }
    }
    const printButton = el("button", { type: "button", class: "button-quiet", text: "Print CV" });
    printButton.addEventListener("click", () => window.print());
    contact.append(printButton);

    cvRoot.append(el("header", { class: "cv-head" },
      el("h1", { text: cv.name || "CV" }),
      cv.summary && el("p", { class: "lead", text: cv.summary }),
      contact));

    // Experience
    const experience = list(cv.experience);
    if (experience.length) {
      const used = Object.keys(categories).filter((key) => experience.some((role) => role.category === key));
      const legend = used.length > 1 && el("ul", { class: "legend", "aria-label": "Highlight colours by kind of work" },
        used.map((key) => el("li", null, el("span", { class: `swatch ${tones[key]}`, "aria-hidden": "true" }), categories[key])));
      const rows = experience.map((role) => el("li", { class: "row" },
        el("p", { class: "row-when", text: period(role.start, role.end) }),
        el("div", { class: "row-body" },
          el("h3", { text: role.role }),
          el("p", { class: "row-org" },
            highlight(role.organization, role.category),
            role.type && el("span", { class: "row-type", text: role.type })),
          list(role.highlights).length > 0 && el("ul", { class: "points" },
            list(role.highlights).map((point) => el("li", { text: point }))))));
      cvRoot.append(section("experience", "Experience", legend, el("ol", { class: "rows" }, rows)));
    }

    // Projects (optional: shown once cv.json has some)
    const projects = list(cv.projects);
    if (projects.length) {
      cvRoot.append(section("projects", "Projects", el("ul", { class: "rows" },
        projects.map((project) => el("li", { class: "row" },
          el("p", { class: "row-when", text: project.year || period(project.start, project.end) }),
          el("div", { class: "row-body" },
            el("h3", { text: project.name }),
            project.description && el("p", { class: "row-note", text: project.description }),
            /^https?:\/\//i.test(project.url || "") && el("p", { class: "row-org" },
              el("a", { href: project.url, rel: "noopener", text: project.url }))))))));
    }

    // Education
    const education = list(cv.education);
    if (education.length) {
      cvRoot.append(section("education", "Education", el("ul", { class: "rows" },
        education.map((item) => el("li", { class: "row" },
          el("p", { class: "row-when", text: period(item.start, item.end) }),
          el("div", { class: "row-body" },
            el("h3", { text: item.degree }),
            el("p", { class: "row-org", text: item.school }),
            item.note && el("p", { class: "row-note", text: item.note })))))));
    }

    // Certificates
    const certificates = list(cv.certificates);
    if (certificates.length) {
      cvRoot.append(section("certificates", "Certificates", el("ul", { class: "rows" },
        certificates.map((item) => el("li", { class: "row" },
          el("p", { class: "row-when", text: item.year || "" }),
          el("div", { class: "row-body" },
            el("h3", { text: item.name }),
            item.issuer && el("p", { class: "row-org", text: item.issuer }),
            item.description && el("p", { class: "row-note", text: item.description })))))));
    }

    // Skills and languages
    const skills = list(cv.skills);
    if (skills.length) {
      cvRoot.append(section("skills", "Skills",
        el("ul", { class: "plain skills" }, skills.map((skill) => el("li", { text: skill })))));
    }
    const languages = list(cv.languages);
    if (languages.length) {
      cvRoot.append(section("languages", "Languages",
        el("ul", { class: "plain languages" }, languages.map((item) =>
          el("li", null, el("strong", { text: item.language }), el("span", { text: item.level }))))));
    }

    cvRoot.append(el("footer", { class: "colophon" },
      el("p", { text: "Built for MIS 251, Information Technology Infrastructures. A Python web service on Render serves this page, and Google Gemini writes the assistant's answers from the CV above." })));
  }

  function showLoadError() {
    cvRoot.textContent = "";
    const reload = el("button", { type: "button", class: "button-quiet", text: "Reload the page" });
    reload.addEventListener("click", () => window.location.reload());
    cvRoot.append(el("p", { class: "cv-status", text: "The CV didn't load. The server may still be waking up." }), el("p", { class: "contact" }, reload));
  }

  /* --------------------------------------------------------- Assistant */

  // Model answers arrive as plain text with optional "- " bullets and **bold**.
  function appendInline(node, text) {
    for (const part of text.split(/(\*\*[^*]+\*\*)/g)) {
      if (/^\*\*[^*]+\*\*$/.test(part)) node.append(el("strong", { text: part.slice(2, -2) }));
      else if (part) node.append(part.replace(/[*`]/g, ""));
    }
  }

  function renderAnswer(text) {
    const fragment = document.createDocumentFragment();
    let listNode = null;
    for (const raw of String(text).replace(/\r/g, "").split("\n")) {
      const line = raw.trim();
      const bullet = line.match(/^(?:([-*•])|(\d+)[.)])\s+(.*)$/);
      if (bullet) {
        const tag = bullet[2] ? "ol" : "ul";
        if (!listNode || listNode.tagName.toLowerCase() !== tag) {
          listNode = el(tag);
          fragment.append(listNode);
        }
        const item = el("li");
        appendInline(item, bullet[3]);
        listNode.append(item);
        continue;
      }
      listNode = null;
      if (!line) continue;
      const paragraph = el("p");
      appendInline(paragraph, line.replace(/^#+\s*/, ""));
      fragment.append(paragraph);
    }
    return fragment;
  }

  function addMessage(kind, text) {
    const node = el("div", { class: `msg msg-${kind}` });
    if (kind === "assistant") node.append(renderAnswer(text));
    else node.append(el("p", { text }));
    if (kind === "error") node.setAttribute("role", "alert");
    messages.append(node);
    messages.scrollTop = messages.scrollHeight;
    return node;
  }

  function showTyping() {
    const node = el("div", { class: "msg msg-assistant" },
      el("span", { class: "typing", "aria-hidden": "true" }, el("i"), el("i"), el("i")),
      el("span", { class: "visually-hidden", text: "Writing an answer" }));
    messages.append(node);
    messages.scrollTop = messages.scrollHeight;
    return node;
  }

  function setBusy(busy) {
    state.busy = busy;
    sendButton.disabled = busy;
    sendButton.textContent = busy ? "Sending" : "Send";
    if (state.suggestions) {
      for (const button of state.suggestions.querySelectorAll("button")) button.disabled = busy;
    }
  }

  function resizeInput() {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 128)}px`;
  }

  async function ask(question) {
    const text = String(question || "").trim();
    if (!text || state.busy) return;

    setBusy(true);
    if (state.suggestions) state.suggestions.hidden = true;
    input.value = "";
    resizeInput();
    addMessage("user", text);
    const typing = showTyping();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: state.history.slice(-12) }),
        signal: controller.signal,
      });
      let data = null;
      try { data = await response.json(); } catch (_) { /* a proxy error page, not JSON */ }
      if (!response.ok || !data || typeof data.reply !== "string") {
        const reason = data && typeof data.error === "string"
          ? data.error
          : "The server didn't answer properly. It may be waking up: wait a few seconds and send the question again.";
        throw Object.assign(new Error(reason), { shown: true });
      }
      typing.remove();
      addMessage("assistant", data.reply);
      state.history.push({ role: "user", text }, { role: "model", text: data.reply });
    } catch (error) {
      typing.remove();
      let reason = "Couldn't reach the server. Check your connection and send the question again.";
      if (error && error.shown) reason = error.message;
      else if (error && error.name === "AbortError") reason = "The answer took longer than a minute. Send the question again.";
      addMessage("error", reason);
      if (!input.value) {
        input.value = text;  // keep the question so it can be sent again
        resizeInput();
      }
    } finally {
      clearTimeout(timer);
      setBusy(false);
      if (!narrow.matches) input.focus();
    }
  }

  function setUpAssistant(cv) {
    const first = firstName(cv);
    const config = (cv && cv.assistant) || {};
    if (first) {
      byId("assistant-title").textContent = `Ask about ${first}`;
      openButton.textContent = `Ask about ${first}`;
    }
    addMessage("assistant", config.greeting ||
      `Hi, I'm the assistant for ${first ? `${first}'s` : "this"} CV. Ask me about experience, skills or education, in English or Turkish.`);

    const questions = list(config.suggestions).filter((item) => typeof item === "string" && item.trim());
    if (questions.length) {
      state.suggestions = el("div", { class: "suggestions" }, questions.map((question) => {
        const button = el("button", { type: "button", text: question });
        button.addEventListener("click", () => ask(question));
        return button;
      }));
      messages.append(state.suggestions);
    }
  }

  function openAssistant() {
    document.body.classList.add("assistant-is-open");
    setTimeout(() => input.focus(), 60);
  }

  function closeAssistant() {
    document.body.classList.remove("assistant-is-open");
    openButton.focus();
  }

  function wireAssistant() {
    composer.addEventListener("submit", (event) => {
      event.preventDefault();
      ask(input.value);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        composer.requestSubmit();
      }
    });
    input.addEventListener("input", resizeInput);
    openButton.addEventListener("click", openAssistant);
    closeButton.addEventListener("click", closeAssistant);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && document.body.classList.contains("assistant-is-open")) closeAssistant();
    });
    narrow.addEventListener("change", () => document.body.classList.remove("assistant-is-open"));
  }

  async function init() {
    wireAssistant();
    let cv = null;
    try {
      const response = await fetch("/api/cv", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      cv = await response.json();
      renderCV(cv);
    } catch (error) {
      console.error("Could not load the CV:", error);
      showLoadError();
    }
    setUpAssistant(cv || {});
  }

  init();
})();
