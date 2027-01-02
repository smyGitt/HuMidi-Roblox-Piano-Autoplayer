{
  info: { script: { version: config.userscriptVersion, homepage: config.userscriptHomepage } },
  registerMenuCommand: function () {
    return Promise.resolve();
  },
  openInTab: function () {
    return Promise.resolve();
  },
  addElement: function (parent, tag, attributes) {
    const element = win.document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (key) {
      element.setAttribute(key, attributes[key]);
    });
    (parent || win.document.body).appendChild(element);
    return Promise.resolve(element);
  },
  xmlHttpRequest: function (details) {
    return win.fetch(details.url, { method: details.method || config.defaultMethod, headers: details.headers, body: details.data }).then(function (response) {
      return response.text().then(function (text) {
        const result = { status: response.status, statusText: response.statusText, responseText: text, finalUrl: response.url };
        if (details.onload) {
          details.onload(result);
        }
        return result;
      });
    }, function (error) {
      if (details.onerror) {
        details.onerror(error);
      }
      throw error;
    });
  }
}
