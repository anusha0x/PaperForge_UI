/* =========================================================
   CHaT BoT — Research Assistant UI
   main.js
   ========================================================= */

// ──────────────────────────────────────────────────────────
// DATA — Sample history groups
// ──────────────────────────────────────────────────────────
const HISTORY_GROUPS = [
  {
    id: "g1",
    title: "Design Thinking",
    preview: "How does double-diamond model work?",
    time: "2m",
    active: true,
  },
  {
    id: "g2",
    title: "E-Commerce Website Code",
    preview: "Generate cart component in React...",
    time: "1h",
    active: false,
  },
  {
    id: "g3",
    title: "Climate Change Research",
    preview: "Summarize IPCC AR6 key findings",
    time: "3h",
    active: false,
  },
  {
    id: "g4",
    title: "Neural Network Architecture",
    preview: "Explain transformer attention mechanism",
    time: "Yesterday",
    active: false,
  },
  {
    id: "g5",
    title: "Quantum Computing Basics",
    preview: "What is quantum entanglement?",
    time: "2d",
    active: false,
  },
];

// ──────────────────────────────────────────────────────────
// MOCK AI RESPONSES (rotate through these)
// ──────────────────────────────────────────────────────────
const AI_RESPONSES = [
  `Great question! Based on the uploaded PDFs and your research context, here's what I found:\n\nThe **Double Diamond model** in design thinking consists of four distinct phases:\n\n1. **Discover** — Broad exploration of the problem space through user research and observation.\n2. **Define** — Synthesising findings to define the core problem statement.\n3. **Develop** — Ideating and prototyping potential solutions.\n4. **Deliver** — Testing, refining, and shipping the final solution.\n\nThis model was developed by the British Design Council in 2005 and remains one of the most widely cited frameworks in human-centred design.`,

  `I've analysed your reference documents using the local RAG pipeline. Here's a synthesis of the relevant sections:\n\nThe transformer architecture introduced by Vaswani et al. (2017) fundamentally changed NLP by replacing recurrent networks with self-attention mechanisms. The key innovation is the **scaled dot-product attention**:\n\n\`\`\`\nAttention(Q, K, V) = softmax(QKᵀ / √d_k) · V\n\`\`\`\n\nThis allows the model to attend to all positions simultaneously, enabling much greater parallelism during training compared to RNNs or LSTMs.`,

  `Based on my offline analysis with **deepseek-r1:14b**, I've outlined a structured approach for your research paper:\n\n**Suggested IEEE-Style Outline:**\n- Abstract (150–250 words)\n- Introduction & Motivation\n- Related Work (Literature Review)\n- Methodology / System Design\n- Experimental Results\n- Discussion & Limitations\n- Conclusion & Future Work\n- References\n\nShall I begin drafting any of these sections using your uploaded PDFs as the knowledge base? I can also run the full 7-agent PaperOrchestra pipeline for a complete 8–10 page manuscript.`,

  `Searching through your uploaded documents... I found **3 relevant passages** across 2 PDFs.\n\nKey findings extracted via ChromaDB vector similarity search:\n\n> *"The proposed multi-agent framework demonstrates a 23% improvement in factual accuracy over single-agent baselines across five benchmark datasets."*\n\nThis aligns with your research hypothesis. I recommend citing this in your Methodology section. Would you like me to auto-generate the BibTeX entry?`,

  `I'm currently running the **Literature Review Agent** from the PaperOrchestra pipeline. This step cross-references your uploaded documents with the embedded knowledge from the local model.\n\nEstimated completion: ~2 minutes on your hardware.\n\nIn the meantime, here's a preliminary summary of themes I'm identifying:\n- Offline LLM inference efficiency\n- Retrieval-Augmented Generation (RAG) architectures  \n- Multi-agent orchestration patterns\n- Academic writing automation\n\nAll seven agents will run sequentially: Outline → Literature Review → Section Writer → Content Refinement → Plotting → Bench → Autorater.`,
];

let aiResponseIndex = 0;
const getNextAIResponse = () => {
  const r = AI_RESPONSES[aiResponseIndex % AI_RESPONSES.length];
  aiResponseIndex++;
  return r;
};

// ──────────────────────────────────────────────────────────
// STATE
// ──────────────────────────────────────────────────────────
let isStreaming = false;
let activeGroupId = "g1";
let uploadedFiles = [];

// ──────────────────────────────────────────────────────────
// DOM REFS
// ──────────────────────────────────────────────────────────
const messagesContainer = document.getElementById("messagesContainer");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const historyList = document.getElementById("historyList");
const searchInput = document.getElementById("searchInput");
const themeToggle = document.getElementById("themeToggle");
const uploadBtn = document.getElementById("uploadBtn");
const fileInput = document.getElementById("fileInput");
const uploadStatus = document.getElementById("uploadStatus");
const chatTitle = document.getElementById("chatTitle");

// ──────────────────────────────────────────────────────────
// RENDER HISTORY
// ──────────────────────────────────────────────────────────
function renderHistory(filter = "") {
  const groups = HISTORY_GROUPS.filter((g) =>
    g.title.toLowerCase().includes(filter.toLowerCase())
  );

  historyList.innerHTML = "";
  groups.forEach((g) => {
    const el = document.createElement("div");
    el.className =
      "history-item" + (g.id === activeGroupId ? " history-item--active" : "");
    el.dataset.id = g.id;
    el.innerHTML = `
      <div class="history-item__dot"></div>
      <div class="history-item__body">
        <div class="history-item__title">${escapeHtml(g.title)}</div>
        <div class="history-item__preview">${escapeHtml(g.preview)}</div>
      </div>
      <div class="history-item__time">${g.time}</div>
    `;
    el.addEventListener("click", () => selectGroup(g.id, g.title));
    historyList.appendChild(el);
  });
}

function selectGroup(id, title) {
  activeGroupId = id;
  chatTitle.textContent = title;
  // Update active state in data
  HISTORY_GROUPS.forEach((g) => (g.active = g.id === id));
  renderHistory(searchInput.value);
  // Clear chat and insert welcome bubble
  messagesContainer.innerHTML = `
    <div class="messages-date-divider"><span>Today</span></div>
  `;
  appendAIMessage(
    `You've opened **${title}**. How can I help you with this research topic? You can also upload PDFs to use as reference material.`
  );
}

// ──────────────────────────────────────────────────────────
// MESSAGE HELPERS
// ──────────────────────────────────────────────────────────
function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Very light markdown-ish renderer (bold, inline code, newlines) */
function renderMarkdown(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/```([\s\S]*?)```/g, "<pre><code>$1</code></pre>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/\n/g, "<br/>");
}

function createMessageGroup(role, senderLabel) {
  const group = document.createElement("div");
  group.className = `message-group message-group--${role}`;
  const sender = document.createElement("div");
  sender.className = "message-sender";
  sender.textContent = senderLabel;
  group.appendChild(sender);
  return group;
}

function appendUserMessage(text) {
  const group = createMessageGroup("user", "You");
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = renderMarkdown(text);
  group.appendChild(bubble);

  // Actions
  group.appendChild(createActions(["Copy Text", "Share"]));
  messagesContainer.appendChild(group);
  scrollToBottom();
}

function appendAIMessage(text) {
  const group = createMessageGroup("ai", "✨ CHaT BoT");
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = renderMarkdown(text);
  group.appendChild(bubble);

  group.appendChild(createActions(["Copy Text", "Regenerate", "Share"]));
  messagesContainer.appendChild(group);
  scrollToBottom();
}

function createActions(labels) {
  const wrapper = document.createElement("div");
  wrapper.className = "message-actions";

  const icons = {
    "Copy Text": `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    Regenerate: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
    Share: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
    "Copy Text": `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  };

  labels.forEach((label) => {
    const btn = document.createElement("button");
    btn.className = "msg-action-btn";
    btn.innerHTML = (icons[label] || "") + " " + label;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      handleAction(label, btn);
    });
    wrapper.appendChild(btn);
  });
  return wrapper;
}

function handleAction(label, btn) {
  if (label === "Copy Text") {
    const bubble = btn.closest(".message-group").querySelector(".message-bubble");
    navigator.clipboard
      .writeText(bubble.innerText)
      .then(() => {
        const orig = btn.innerHTML;
        btn.innerHTML = "✓ Copied";
        setTimeout(() => (btn.innerHTML = orig), 1500);
      })
      .catch(() => {});
  }
  if (label === "Regenerate") {
    btn.innerHTML = "⟳ Regenerating...";
    setTimeout(() => {
      btn.closest(".message-group").remove();
      streamAIResponse(getNextAIResponse());
    }, 400);
  }
}

// ──────────────────────────────────────────────────────────
// STREAMING (mock)
// ──────────────────────────────────────────────────────────
function showTypingIndicator() {
  const group = createMessageGroup("ai", "✨ CHaT BoT");
  const indicator = document.createElement("div");
  indicator.className = "typing-indicator";
  indicator.id = "typingIndicator";
  for (let i = 0; i < 3; i++) {
    const dot = document.createElement("div");
    dot.className = "typing-dot";
    indicator.appendChild(dot);
  }
  group.appendChild(indicator);
  group.id = "typingGroup";
  messagesContainer.appendChild(group);
  scrollToBottom();
}

function removeTypingIndicator() {
  const g = document.getElementById("typingGroup");
  if (g) g.remove();
}

async function streamAIResponse(fullText) {
  isStreaming = true;
  sendBtn.disabled = true;

  // Show typing for a moment
  showTypingIndicator();
  await delay(800 + Math.random() * 500);
  removeTypingIndicator();

  // Create the message group with empty bubble
  const group = createMessageGroup("ai", "✨ CHaT BoT");
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  group.appendChild(bubble);
  messagesContainer.appendChild(group);
  scrollToBottom();

  // Stream characters with variable speed
  let displayed = "";
  const chars = [...fullText]; // handle multi-byte chars

  for (let i = 0; i < chars.length; i++) {
    displayed += chars[i];
    bubble.innerHTML =
      renderMarkdown(displayed) + `<span class="streaming-cursor"></span>`;
    scrollToBottom();

    // Variable typing speed: fast for normal chars, pause at punctuation
    const ch = chars[i];
    let waitMs = 8 + Math.random() * 12;
    if (ch === "." || ch === "!" || ch === "?") waitMs = 120 + Math.random() * 80;
    else if (ch === ",") waitMs = 50;
    else if (ch === "\n") waitMs = 60;
    await delay(waitMs);
  }

  // Remove cursor, finalise
  bubble.innerHTML = renderMarkdown(fullText);
  group.appendChild(createActions(["Copy Text", "Regenerate", "Share"]));

  isStreaming = false;
  sendBtn.disabled = false;
  scrollToBottom();
}

// ──────────────────────────────────────────────────────────
// SEND
// ──────────────────────────────────────────────────────────
function sendMessage() {
  const text = messageInput.value.trim();
  if (!text || isStreaming) return;

  appendUserMessage(text);
  messageInput.value = "";
  autoResizeTextarea(messageInput);

  // Simulate backend delay then stream response
  const response = getNextAIResponse();
  streamAIResponse(response);
}

// ──────────────────────────────────────────────────────────
// UTILS
// ──────────────────────────────────────────────────────────
function delay(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

function scrollToBottom() {
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function autoResizeTextarea(ta) {
  ta.style.height = "auto";
  ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
}

// ──────────────────────────────────────────────────────────
// EVENTS
// ──────────────────────────────────────────────────────────

// Send button
sendBtn.addEventListener("click", sendMessage);

// Enter to send (Shift+Enter = newline)
messageInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Auto-resize textarea
messageInput.addEventListener("input", () => autoResizeTextarea(messageInput));

// History search
searchInput.addEventListener("input", () => renderHistory(searchInput.value));

// Add new group
document.getElementById("addGroupBtn").addEventListener("click", () => {
  const name = prompt("New group name:");
  if (name && name.trim()) {
    const id = "g" + Date.now();
    HISTORY_GROUPS.unshift({
      id,
      title: name.trim(),
      preview: "New chat group",
      time: "Now",
      active: false,
    });
    renderHistory(searchInput.value);
    selectGroup(id, name.trim());
  }
});

// Theme toggle
themeToggle.addEventListener("click", () => {
  const html = document.documentElement;
  const isDark = html.dataset.theme === "dark";
  html.dataset.theme = isDark ? "light" : "dark";
});

// File upload
uploadBtn.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", (e) => {
  const files = Array.from(e.target.files);
  if (!files.length) return;

  uploadedFiles = [...uploadedFiles, ...files];
  const names = files.map((f) => f.name).join(", ");
  uploadStatus.textContent = `📎 ${uploadedFiles.length} PDF${uploadedFiles.length > 1 ? "s" : ""} attached`;

  appendAIMessage(
    `I've received **${files.length}** PDF file${files.length > 1 ? "s" : ""}: *${names}*.\n\nI'll process ${files.length > 1 ? "these" : "this"} through the local ChromaDB pipeline to build a vector index for RAG queries. This runs entirely offline on your machine. Once indexed, you can ask me questions about the content.`
  );

  // Reset input so same file can be re-selected
  fileInput.value = "";
});

// ──────────────────────────────────────────────────────────
// INIT
// ──────────────────────────────────────────────────────────
(function init() {
  renderHistory();

  // Welcome message
  appendAIMessage(
    `Hello! I'm your **Offline AI Research Paper Assistant** powered by deepseek-r1:14b via Ollama.\n\nHere's what I can do:\n- 🔍 **RAG Search** through your uploaded PDFs via ChromaDB\n- 📝 **Generate** full 8–10 page academic papers using the 7-agent PaperOrchestra pipeline\n- 📄 **Export** to IEEE-style two-column PDF via ReportLab\n\nUpload your reference PDFs using the toolbar below, then describe your research topic to get started.`
  );
})();