/* SupportBot demo (front-end only)
   - Multi-turn context memory (orderId, issue, stage, lastIntent)
   - Intent recognition (keyword + regex entity extraction)
   - Template-based dialogue policy to ask targeted follow-ups
*/

const $chat = document.getElementById('chat');
const $form = document.getElementById('form');
const $sendBtn = $form.querySelector('button[type="submit"]');
const $input = document.getElementById('input');
const $btnClear = document.getElementById('btnClear');
const $btnDemo1 = document.getElementById('btnDemo1');
const $btnDemo2 = document.getElementById('btnDemo2');
const $btnTheme = document.getElementById('btnTheme');
const $demoStatus = document.getElementById('demoStatus');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function addMessage(role, text, metaTag) {
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.innerHTML = escapeHtml(text);

  const meta = document.createElement('div');
  meta.className = 'meta';
  const tagHtml =
    metaTag && String(metaTag).trim()
      ? `<span class="tag">${escapeHtml(String(metaTag))}</span>`
      : `<span class="tag" style="visibility:hidden">tag</span>`;
  const timeText = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  meta.innerHTML = `<span>${role === 'user' ? 'You' : 'SupportBot'}</span>${tagHtml}<span class="time">${timeText}</span>`;

  const bubbleWrap = document.createElement('div');
  bubbleWrap.className = 'bubble-wrap';

  const avatar = document.createElement('div');
  avatar.className = `avatar ${role}`;
  avatar.innerHTML = role === 'user' ? getUserIconSvg() : getBotIconSvg();

  bubbleWrap.appendChild(avatar);
  bubbleWrap.appendChild(bubble);

  wrap.appendChild(meta);
  wrap.appendChild(bubbleWrap);

  $chat.appendChild(wrap);
  $chat.scrollTop = $chat.scrollHeight;
}

function getBotIconSvg() {
  // Simple “support bot” mark: chat bubble + spark.
  return `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M20 14.5c0 .9-.7 1.6-1.6 1.6H9l-4.2 3.2 1-3.2H5.6c-.9 0-1.6-.7-1.6-1.6V6.6C4 5.7 4.7 5 5.6 5h12.8c.9 0 1.6.7 1.6 1.6v8Z"/>
  <path d="M14.6 8.9l.6 1.2 1.2.6-1.2.6-.6 1.2-.6-1.2-1.2-.6 1.2-.6.6-1.2Z" fill="currentColor" stroke="none"/>
  <path d="M8.1 10.6h2.6" />
  <path d="M8.1 13h4.1" />
</svg>`;
}

function getUserIconSvg() {
  // Human-ish silhouette with a small smile.
  return `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M20 21v-2.2c0-2.3-1.9-4.2-4.2-4.2H8.2C5.9 14.6 4 16.5 4 18.8V21" />
  <path d="M12 12.8c2.2 0 4-1.8 4-4s-1.8-4-4-4-4 1.8-4 4 1.8 4 4 4Z" />
  <path d="M9.3 9.2h.01" stroke-width="3" />
  <path d="M14.7 9.2h.01" stroke-width="3" />
  <path d="M9.7 12c.8.8 1.9 1.2 2.3 1.2.4 0 1.5-.4 2.3-1.2" fill="none"/>
  <path d="M8.9 11.2c-.2-.2-.4-.5-.6-.9" opacity=".25"/>
  <path d="M15.1 11.2c.2-.2.4-.5.6-.9" opacity=".25"/>
</svg>`;
}

function extractOrderId(text) {
  // Common patterns: "#104857", "order 993311", "104857"
  const m = text.match(/(?:\border\b\s*)?([#]?\b\d{6,}\b)/i);
  if (!m) return null;
  const cleaned = m[1].replace('#', '');
  return cleaned.length ? cleaned : null;
}

function normalizeIssue(text) {
  const t = text.toLowerCase();

  if (/\brefund\b|\bcharge\b|\bcharged\b|\breturn\b/.test(t)) return 'refund';
  if (
    /\blost\b|\bmissing\b|\bnot received\b|\bnever received\b/.test(t) ||
    /\bdon'?t have it\b|\bdont have it\b/.test(t) ||
    /\b(seems|marked)?\s*delivered\b.*\b(don'?t|dont)\s*have\b/.test(t)
  ) {
    return 'lost package';
  }
  if (/\bdelayed\b|\blate\b/.test(t)) return 'shipping delay';
  if (/\bdamaged\b|\bbroken\b|\bdefective\b/.test(t)) return 'damaged item';

  if (/\bcan't login\b|\bcan't log in\b|\blogin problem\b|\bpassword\b|\breset password\b/.test(t)) return 'login problem';
  if (/\bcrash(ed)?\b|\bfreez(e|ing)\b|\bbug\b|\berror\b/.test(t)) return 'app issue';
  if (/\bwrong\b.*\bitem\b|\breceived\b.*\bwrong\b|\bincorrect\b/.test(t)) return 'wrong item';

  return null;
}

function recognizeIntent(text, context) {
  const t = text.toLowerCase().trim();
  const orderId = extractOrderId(text);
  const issueCandidate = normalizeIssue(text);

  const intentRules = [
    {
      intent: 'greeting',
      test: /\b(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(t),
      priority: 60,
    },
    {
      intent: 'human_handoff',
      test: /\b(agent|representative|human|someone|support team|talk to)\b/.test(t),
      priority: 85,
    },
    {
      intent: 'order_status',
      test: /\b(where is my order|order status|track(ing)?|shipping status|in transit|delivered|waiting for my order|where('?s| is) my order|my order is)\b/.test(t),
      priority: 70,
    },
    {
      intent: 'refund_request',
      test: /\b(refund|money back|chargeback|credit)\b/.test(t),
      priority: 75,
    },
    {
      intent: 'shipping_question',
      test: /\b(shipping|deliver(y|ed)|arrival|late|delayed|out for delivery)\b/.test(t),
      priority: 65,
    },
    {
      intent: 'report_issue',
      test: /\b(help|issue|problem|broken|damaged|missing|lost|wrong|not working|doesn't work|wont|won't)\b/.test(t),
      priority: 55,
    },
    {
      intent: 'troubleshoot',
      test: /\bphoto(s)?\b|\bpictures?\b|\bevidence\b/.test(t),
      priority: 45,
    },
    {
      intent: 'troubleshoot',
      test: /\b(cannot|can't|unable|error|doesn't|won't|stuck|failed)\b/.test(t),
      priority: 50,
    },
  ];

  let best = { intent: 'unknown', score: 0 };
  for (const r of intentRules) {
    if (r.test) {
      if (r.priority > best.score) best = { intent: r.intent, score: r.priority };
    }
  }

  // If the message starts with a greeting but it clearly sounds like support,
  // treat it as follow-up so the stage-machine can continue.
  if (best.intent === 'greeting') {
    const looksLikeSupport =
      /\border\b|\brefund\b|\bshipping\b|\bdelivery\b|\bdelivered\b|\bmissing\b|\blost\b|\bdamaged\b|\bbroken\b|\bwrong\b|\blogin\b|\bpassword\b|\breset password\b|\bphoto(s)?\b|\bevidence\b|\bdelay\b|\blate\b/.test(t);
    if (looksLikeSupport || (context.stage && context.stage !== 'intro' && context.stage !== 'resolved')) {
      best.intent = 'follow_up';
    }
  }

  // If user is vague but we are already mid-collection, treat it as follow-up.
  if (best.intent === 'unknown' && context.stage && String(context.stage).startsWith('await_')) {
    best.intent = 'follow_up';
  }

  return {
    intent: best.intent,
    confidence: best.score ? Math.min(0.95, 0.55 + best.score / 200) : 0.2,
    orderId,
    issue: issueCandidate,
  };
}

function extractDeliveryStatus(text) {
  const t = text.toLowerCase();
  if (/\bdelivered\b|\breceived\b/.test(t)) return 'delivered';
  if (/\bout for delivery\b/.test(t)) return 'out for delivery';
  if (/\bin transit\b/.test(t) || /\bon the way\b/.test(t) || /\bprocessing\b/.test(t)) return 'in transit';
  if (/\b(delayed|late)\b/.test(t)) return 'delayed';
  return null;
}

function extractHasPhotos(text) {
  const t = text.toLowerCase();
  const mentions = /\bphoto(s)?\b|\bpictures?\b|\bevidence\b/.test(t);
  if (!mentions) return null;
  if (/\b(no|don't have|dont have|without)\b/.test(t)) return false;
  if (/\b(i have|i've|i got|uploaded|upload|yes)\b/.test(t)) return true;
  return null; // mention without clarity
}

function extractOutcomeChoice(text) {
  const t = text.toLowerCase();
  if (/\brefund\b|\bmoney back\b|\bchargeback\b|\bcredit\b/.test(t)) return 'refund';
  if (/\breplacement\b|\bship.*replacement\b|\bnew (one|item|product)\b|\bsend.*new\b/.test(t)) return 'replacement';
  if (/\btracking\b|\blatest update\b|\bupdate\b/.test(t)) return 'tracking_update';
  return null;
}

function extractContactMethod(text) {
  const t = text.toLowerCase();
  if (/\bemail\b/.test(t)) return 'email';
  if (/\bphone\b|\bcall\b|\btext\b/.test(t)) return 'phone';
  return null;
}

function extractAddressConfirmed(text) {
  const t = text.toLowerCase();
  const yes = /\b(yes|yeah|yep|correct|right|confirmed)\b/.test(t);
  const no = /\b(no|nope|not correct|incorrect|wrong)\b/.test(t);
  const mentions = /\b(address|delivery)\b/.test(t);
  if (yes && mentions) return true;
  if (no && mentions) return false;
  // If user only answers "yes" to the address question, still treat as confirmation.
  if (yes && !no) return true;
  return null;
}

function looksLikeDetailedWrongItemReply(text) {
  const t = text.toLowerCase();
  if (/\b(received|got|i received|i got)\b/.test(t)) return true;
  if (/\b(expected|should have|what i ordered|instead)\b/.test(t)) return true;
  if (t.length > 35 && !/^(yes|no|yep|nope|ok|okay|sure)$/i.test(t.trim())) return true;
  return false;
}

function stageFromIssue(context) {
  switch (context.issue) {
    case 'lost package':
      return 'await_delivery_status';
    case 'damaged item':
      return 'await_photos';
    case 'wrong item':
      return 'await_wrong_item_details';
    case 'shipping delay':
      return 'await_outcome';
    case 'refund':
      return 'await_refund_reason';
    case 'login problem':
      return 'await_login_error';
    case 'app issue':
      return 'await_app_error';
    default:
      return 'await_issue';
  }
}

function buildResponse(userText, context, intentObj) {
  const t = userText.toLowerCase();
  const prevIssue = context.issue;
  const prevOrderId = context.orderId;

  // Memory updates (order / issue refinement is always allowed).
  if (intentObj.orderId) context.orderId = intentObj.orderId;
  if (intentObj.issue) context.issue = intentObj.issue;

  const deliveryStatus = extractDeliveryStatus(userText);
  if (deliveryStatus) context.deliveryStatus = deliveryStatus;

  const hasPhotos = extractHasPhotos(userText);
  if (hasPhotos !== null) context.hasPhotos = hasPhotos;

  const outcome = extractOutcomeChoice(userText);
  if (outcome) context.requestedOutcome = outcome;

  const contactMethod = extractContactMethod(userText);
  if (contactMethod) context.contactMethod = contactMethod;

  const addressConfirmed = extractAddressConfirmed(userText);
  if (addressConfirmed !== null) context.addressConfirmed = addressConfirmed;

  const issueChanged = Boolean(intentObj.issue) && intentObj.issue !== prevIssue;
  const orderChanged = Boolean(intentObj.orderId) && intentObj.orderId !== prevOrderId;
  if (issueChanged || orderChanged) {
    // Reset downstream “missing pieces” so we don't ask the same question twice.
    context.deliveryStatus = null;
    context.hasPhotos = null;
    context.addressConfirmed = null;
    context.requestedOutcome = null;
    context.contactMethod = null;

    // Re-apply what we extracted from the current message, since it should
    // still be valid even when the issue/order changed mid-conversation.
    if (deliveryStatus) context.deliveryStatus = deliveryStatus;
    if (hasPhotos !== null) context.hasPhotos = hasPhotos;
    if (addressConfirmed !== null) context.addressConfirmed = addressConfirmed;
    if (outcome) context.requestedOutcome = outcome;
    if (contactMethod) context.contactMethod = contactMethod;
  }

  context.lastIntent = intentObj.intent;
  context.lastUserText = userText;

  const looksLikeSupport =
    /\border\b|\brefund\b|\bshipping\b|\bdelivery\b|\bdelivered\b|\bmissing\b|\blost\b|\bdamaged\b|\bbroken\b|\bwrong\b|\blogin\b|\bpassword\b|\breset password\b|\bphoto(s)?\b|\bevidence\b|\bdelay\b|\blate\b/.test(t);

  const render = () => {
    // Prevent runaway recursion when a stage immediately transitions.
    if (render._depth > 6) return 'Could you share a tiny bit more detail so I can proceed?';
    render._depth += 1;

    // Greeting-only fallback: if the user truly just says hi, don't jump into collecting details.
    if (context.stage === 'intro' && intentObj.intent === 'greeting' && !looksLikeSupport) {
      return 'Hi! I’m SupportBot. Tell me what’s going on with your order.';
    }

    // If we're in intro/resolved, pick a sensible stage from available context.
    if (!context.stage || context.stage === 'intro') {
      if (!context.orderId) {
        context.stage = 'await_order_id';
      } else if (!context.issue) {
        context.stage = 'await_issue';
      } else {
        context.stage = stageFromIssue(context);
      }
    }

    // Human handoff is best-effort, but still stage-driven.
    if (intentObj.intent === 'human_handoff') {
      if (!context.orderId) {
        context.stage = 'await_order_id';
      } else {
        context.stage = 'await_contact_method';
      }
      return render();
    }

    const askOrderId = () => `Sure—what’s your order ID? (Example: \`#123456\`)`;
    const askIssue = () =>
      `What’s the main issue with order ${context.orderId}? (Lost/missing delivery, damaged item, wrong item, refund request, or shipping delay.)`;
    const askDeliveryStatus = () =>
      `For order ${context.orderId}, what does tracking show: “delivered”, “in transit”, or “out for delivery”?`;
    const askDeliveryAddress = () =>
      `Can you confirm the delivery address is correct and the tracking details look right for order ${context.orderId}?`;
    const askPhotos = () =>
      `Do you have photos of the damage for order ${context.orderId}? (In this demo, you can just say “I have photos”.)`;
    const askOutcome = () => {
      if (context.issue === 'shipping delay') {
        return `For order ${context.orderId}, do you want the latest tracking update or a refund option if it doesn’t arrive soon?`;
      }
      if (context.issue === 'lost package') {
        return `For order ${context.orderId}, would you prefer a replacement shipment or a refund?`;
      }
      if (context.issue === 'wrong item') {
        return `For order ${context.orderId}, would you prefer a refund or a replacement?`;
      }
      // damaged item / refund / default
      return `For order ${context.orderId}, would you prefer a refund or a replacement?`;
    };
    const askRefundReason = () =>
      `For order ${context.orderId}, what’s the reason for the refund? (Damaged item, wrong item, missing delivery, late delivery, or something else.)`;
    const askWrongItemDetails = () =>
      `For order ${context.orderId}, what did you receive, and what did you expect?`;

    switch (context.stage) {
      case 'await_order_id': {
        if (context.orderId) {
          context.stage = 'await_issue';
          return render();
        }
        return askOrderId();
      }
      case 'await_issue': {
        if (context.issue) {
          context.stage = stageFromIssue(context);
          return render();
        }
        return askIssue();
      }
      case 'await_refund_reason': {
        // If we learned a more specific issue (e.g., damaged item), move on.
        if (context.issue && context.issue !== 'refund') {
          context.stage = stageFromIssue(context);
          return render();
        }
        return askRefundReason();
      }
      case 'await_delivery_status': {
        if (context.deliveryStatus) {
          context.stage = 'await_delivery_address';
          return render();
        }
        return askDeliveryStatus();
      }
      case 'await_delivery_address': {
        if (context.addressConfirmed === true) {
          context.stage = 'await_outcome';
          return render();
        }
        if (context.addressConfirmed === false) {
          context.stage = 'resolved';
          return `Thanks—if the delivery address is incorrect, please update it so we can re-ship it for order ${context.orderId}. (Demo resolved)`;
        }
        return askDeliveryAddress();
      }
      case 'await_photos': {
        if (context.hasPhotos === true) {
          context.stage = 'await_outcome';
          return render();
        }
        if (context.hasPhotos === false) return askPhotos();
        return askPhotos();
      }
      case 'await_wrong_item_details': {
        if (looksLikeDetailedWrongItemReply(userText)) {
          context.stage = 'await_outcome';
          return render();
        }
        return askWrongItemDetails();
      }
      case 'await_outcome': {
        if (context.requestedOutcome) {
          const outcome = context.requestedOutcome;
          context.stage = 'resolved';
          if (outcome === 'refund') return `All set—I’ll process a refund for order ${context.orderId}. (Demo resolved)`;
          if (outcome === 'replacement') return `Great—I’ll arrange a replacement for order ${context.orderId}. (Demo resolved)`;
          if (outcome === 'tracking_update') return `Okay—I’ll guide the tracking update for order ${context.orderId}. (Demo resolved)`;
          return `Got it for order ${context.orderId}. (Demo resolved)`;
        }
        return askOutcome();
      }
      case 'await_contact_method': {
        if (context.contactMethod) {
          context.stage = 'resolved';
          return `Thanks—I’ll route this for order ${context.orderId} via ${context.contactMethod}. (Demo resolved)`;
        }
        return `For order ${context.orderId}, what’s best: email or phone?`;
      }
      case 'await_login_error': {
        context.stage = 'resolved';
        return `Got it—login issue noted. Try resetting your password, make sure you're using the same email, and switch to incognito if needed. (Demo resolved)`;
      }
      case 'await_app_error': {
        context.stage = 'resolved';
        return `Thanks—app issue noted. Does it crash, freeze, or show an error code? If you have an error code, paste it here. (Demo resolved)`;
      }
      case 'resolved': {
        // If they keep talking about the same order, treat it as a follow-up without looping.
        if (intentObj.issue) {
          context.stage = stageFromIssue(context);
          return render();
        }
        if (intentObj.intent === 'refund_request') {
          context.issue = 'refund';
          context.stage = 'await_refund_reason';
          return render();
        }
        return `Anything else you need for order ${context.orderId}? If you want, tell me what outcome you prefer (refund or replacement).`;
      }
      default: {
        // If stage got out of sync, re-derive.
        if (!context.orderId) context.stage = 'await_order_id';
        else if (!context.issue) context.stage = 'await_issue';
        else context.stage = stageFromIssue(context);
        return render();
      }
    }
  };

  render._depth = 0;
  return render();
}

function createInitialContext() {
  return {
    orderId: null,
    issue: null,
    stage: 'intro',
    lastIntent: null,
    lastUserText: null,
    deliveryStatus: null,
    hasPhotos: null,
    addressConfirmed: null,
    requestedOutcome: null,
    contactMethod: null,
  };
}

function stageLabel(stage) {
  const map = {
    'await_order_id': 'order id',
    'await_issue': 'issue',
    'await_delivery_status': 'delivery',
    'await_delivery_address': 'address',
    'await_photos': 'photos',
    'await_wrong_item_details': 'wrong item',
    'await_outcome': 'outcome',
    'await_contact_method': 'contact',
    'await_refund_reason': 'refund reason',
    'await_login_error': 'login',
    'await_app_error': 'app error',
    'resolved': 'resolved',
    'intro': 'intro',
  };
  return map[stage] ?? stage;
}

function buildMetaTag(intentObj, context) {
  const parts = [];
  if (context.orderId) parts.push(`#${context.orderId}`);
  if (intentObj?.intent) parts.push(intentObj.intent);
  if (context?.stage) parts.push(stageLabel(context.stage));
  // Keep meta short for the UI tag chip.
  return parts.slice(0, 3).join(' · ');
}

async function handleUserTurn(userText, state, sessionId) {
  if (state.sessionId !== sessionId) return null;

  // Work on a copy so "Clear" can reset the active conversation safely.
  const workingContext = JSON.parse(JSON.stringify(state.context));

  const intentObj = recognizeIntent(userText, workingContext);
  if (state.sessionId !== sessionId) return null;

  const assistantText = buildResponse(userText, workingContext, intentObj);
  await sleep(250);
  if (state.sessionId !== sessionId) return null;

  state.context = workingContext;
  addMessage('assistant', assistantText, buildMetaTag(intentObj, state.context));
  return assistantText;
}

function clearChat() {
  $chat.innerHTML = '';
}

async function startChatWithGreeting() {
  // Cancel any queued messages so we don't mix conversations.
  state.sessionId += 1;
  const itemsToResolve = state.queue;
  state.queue = [];
  for (const item of itemsToResolve) item.resolve(null);

  state.busy = false;
  setUiBusy(false);

  clearChat();
  state.context = createInitialContext();
  addMessage(
    'assistant',
    'Hi! Share your order ID and what went wrong (refund, missing delivery, damaged item, or shipping delay).',
    'greeting',
  );
  $input.focus();
}

const state = {
  context: createInitialContext(),
  busy: false,
  queue: [],
  sessionId: 0,
};

function setUiBusy(isBusy) {
  $input.disabled = isBusy;
  if ($sendBtn) $sendBtn.disabled = isBusy;
  $btnDemo1.disabled = isBusy;
  $btnDemo2.disabled = isBusy;
}

async function processQueue(sessionId) {
  if (state.busy) return;
  state.busy = true;
  setUiBusy(true);

  while (state.queue.length) {
    const item = state.queue.shift();
    // If a new session started (clear/reset), ignore this turn.
    const result = await handleUserTurn(item.text, state, sessionId);
    item.resolve(result);
  }

  state.busy = false;
  setUiBusy(false);
  if (state.sessionId === sessionId) $input.focus();
}

async function sendMessage(text) {
  const trimmed = text.trim();
  if (!trimmed) return null;

  addMessage('user', trimmed);
  $input.value = '';

  return new Promise((resolve) => {
    state.queue.push({ text: trimmed, resolve });
    if (!state.busy) void processQueue(state.sessionId);
  });
}

$form.addEventListener('submit', (e) => {
  e.preventDefault();
  void sendMessage($input.value);
});

// Keyboard UX: Ctrl+Enter sends immediately.
$input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) {
    e.preventDefault();
    void sendMessage($input.value);
  }
});

$btnClear.addEventListener('click', () => {
  void startChatWithGreeting();
});

async function runDemo(turns, label) {
  // Don't interrupt an active turn stream.
  if (state.busy) return;
  if ($demoStatus) $demoStatus.textContent = label ? `Running demo: ${label}` : 'Running demo...';

  await startChatWithGreeting();
  for (const t of turns) {
    await sendMessage(t);
    // Slight pause so it feels “human”
    await sleep(180);
  }

  if ($demoStatus) $demoStatus.textContent = '';
}

$btnDemo1.addEventListener('click', () => {
  void runDemo([
    "Hi, I’m waiting for my order.",
    "It’s #104857.",
    "It says delivered but I don’t have it.",
  ], 'Lost package');
});

$btnDemo2.addEventListener('click', () => {
  void runDemo([
    "I want a refund for my order.",
    "#993311, item arrived damaged.",
    "I have photos of the damage.",
  ], 'Refund request');
});

// Boot
function applyTheme(theme) {
  const normalized = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = normalized;
  if ($btnTheme) {
    $btnTheme.textContent = normalized === 'light' ? 'Theme: Light' : 'Theme: Dark';
  }
}

function initTheme() {
  const saved = localStorage.getItem('supportbot_theme');
  const preferred = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  applyTheme(saved === 'light' || saved === 'dark' ? saved : preferred);

  if ($btnTheme) {
    $btnTheme.addEventListener('click', () => {
      const current = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
      const next = current === 'light' ? 'dark' : 'light';
      localStorage.setItem('supportbot_theme', next);
      applyTheme(next);
    });
  }
}

initTheme();
startChatWithGreeting();

