(function (config, win) {
  const doc = win.document;
  const scorePath = new RegExp(config.scorePathPattern);
  let originalTitle = "";
  let restoreTimer = null;
  let button = null;
  let pending = false;

  function isScorePage() {
    return config.hosts.indexOf(win.location.hostname) !== -1 && scorePath.test(win.location.pathname);
  }

  function readAuthor() {
    const meta = doc.querySelector('meta[property="musescore:author"]');
    const content = meta ? meta.getAttribute("content") : null;
    return content && content.trim() ? content.trim() : null;
  }

  function announce() {
    if (restoreTimer === null) {
      originalTitle = doc.title;
    } else {
      win.clearTimeout(restoreTimer);
    }
    const meta = { url: win.location.origin + win.location.pathname, author: readAuthor() };
    doc.title = config.titlePrefix + JSON.stringify(meta);
    restoreTimer = win.setTimeout(function () {
      doc.title = originalTitle;
      restoreTimer = null;
    }, config.restoreMs);
  }

  function findMidiButton() {
    const buttons = Array.prototype.slice.call(doc.querySelectorAll("button"));
    for (let i = 0; i < buttons.length; i++) {
      if (buttons[i].id !== config.buttonId && buttons[i].textContent.indexOf(config.midiLabel) !== -1) {
        return buttons[i];
      }
    }
    return null;
  }

  function setLabel(text) {
    if (button) {
      button.textContent = text;
    }
  }

  function waitForMidiButton(waited) {
    const found = findMidiButton();
    if (found) {
      found.click();
      return;
    }
    if (waited >= config.maxWaitMs) {
      pending = false;
      setLabel(config.labels.missing);
      return;
    }
    win.setTimeout(function () {
      waitForMidiButton(waited + config.pollMs);
    }, config.pollMs);
  }

  function start() {
    if (pending) {
      return;
    }
    pending = true;
    setLabel(config.labels.busy);
    announce();
    waitForMidiButton(0);
  }

  win.__humidiDownloadResult = function (ok) {
    pending = false;
    setLabel(ok ? config.labels.done : config.labels.failed);
  };

  function install() {
    if (!isScorePage() || doc.getElementById(config.buttonId)) {
      return;
    }
    button = doc.createElement("button");
    button.id = config.buttonId;
    button.type = "button";
    button.style.cssText = config.buttonCss;
    button.textContent = config.labels.idle;
    button.addEventListener("click", start);
    doc.body.appendChild(button);
  }

  return { install: install, announce: announce, isScorePage: isScorePage };
})
