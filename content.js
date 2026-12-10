async function translateViaBG(text) {
  const resp = await chrome.runtime.sendMessage({ type: "TRADUX_TRANSLATE", text });
  if (!resp)       return "⚠️ No response from the service worker.";
  if (resp.error)  return `⚠️ ${resp.error}`;
  return resp.text;
}

function extractTweetText(element) {
  let result = "";
  for (const node of element.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      result += node.textContent;
    } else if (node.nodeName === "IMG") {
      result += node.alt || "";
    } else if (node.nodeName === "BR") {
      result += "\n";
    } else if (["SPAN", "A", "DIV"].includes(node.nodeName)) {
      result += extractTweetText(node); // recurse into nested inline wrappers
    }
  }
  return result;
}

// X serves two different web clients (it has switched back and forth), so
// each lookup tries the classic React Native Web markup first, then the
// newer Tailwind-based markup.

// True if `el` belongs to `tweet` itself, and not to a nested/quoted post,
// the engagement row (reply/repost/like…) or the inline reply box.
function ownedBy(tweet, el) {
  return el.closest("article") === tweet
      && !el.closest('[role="group"]')
      && !el.closest("form")
      && !el.closest('article [role="link"]'); // quoted post (classic client)
}

function findTextElement(tweet) {
  const candidates = [
    ...tweet.querySelectorAll('[data-testid="tweetText"]'),         // classic
    ...tweet.querySelectorAll('div[dir="auto"].whitespace-pre-wrap'), // new
  ];
  return candidates.find(el => ownedBy(tweet, el) && !el.closest('[aria-hidden="true"]'));
}

// The header's "…" menu button. Language-independent.
function findMoreButton(tweet) {
  const candidates = [
    ...tweet.querySelectorAll('button[data-testid="caret"]'),                              // classic
    ...tweet.querySelectorAll('button[data-slot="xds-menu-trigger"][aria-haspopup="menu"]'), // new
  ];
  return candidates.find(el => ownedBy(tweet, el));
}

function addTranslateButtons() {
  if (location.pathname.startsWith("/notifications")) return;

  document.querySelectorAll("article").forEach(tweet => {
    if (tweet.querySelector(":scope .tradux-btn")) return;

    const textElement = findTextElement(tweet);
    if (!textElement) return;

    const moreButton = findMoreButton(tweet);
    const actions = moreButton?.parentElement;
    if (!actions) return;

    const translateBtn = document.createElement("button");
    translateBtn.type = "button";
    translateBtn.className = "tradux-btn";
    translateBtn.innerText = "🌐";
    translateBtn.title = "Translate";
    Object.assign(translateBtn.style, {
      background: "none", border: "none", cursor: "pointer",
      fontSize: "16px", color: "inherit", lineHeight: "1",
      width: "32px", height: "32px", margin: "-8px 0", padding: "0",
      display: "flex", alignItems: "center", justifyContent: "center",
      borderRadius: "9999px", flexShrink: "0",
    });

    translateBtn.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      translateBtn.disabled = true;
      translateBtn.innerText = "⏳";

      const tweetText = extractTweetText(textElement);

      const translation = await translateViaBG(tweetText);

      // Remove any previous translation on this tweet before adding a new one
      tweet.querySelector(".tradux-result")?.remove();

      const result = document.createElement("div");
      result.className = "tradux-result";
      result.innerText = translation;
      Object.assign(result.style, {
        marginTop: "5px", padding: "6px", borderRadius: "6px",
        whiteSpace: "pre-wrap", fontSize: "14px", lineHeight: "1.4",
        backgroundColor: "rgba(128,128,128,0.15)", color: "inherit",
      });

      textElement.insertAdjacentElement("afterend", result);
      translateBtn.innerText = "🌐";
      translateBtn.disabled = false;
    };

    actions.insertBefore(translateBtn, moreButton);
  });
}

setInterval(addTranslateButtons, 2000);
