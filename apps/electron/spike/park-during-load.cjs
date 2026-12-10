"use strict";

// apps/electron/spike/park-during-load.ts
var import_electron = require("electron");
var import_node_http = require("node:http");
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var ACT_AFTER_MS = 400;
var PAGE_TOTAL_MS = 3e3;
async function slowServer() {
  const server = (0, import_node_http.createServer)((_req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.write("<!doctype html><html><body><h1>slow</h1>");
    setTimeout(() => res.end("<p>done</p></body></html>"), PAGE_TOTAL_MS);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return { server, port };
}
function readRejection(error) {
  const fields = error;
  return {
    message: fields?.message ?? String(error),
    errno: typeof fields?.errno === "number" ? fields.errno : null,
    code: fields?.code ?? "",
    url: fields?.url ?? ""
  };
}
async function scenario(name, actionDescription, act, port) {
  const win = new import_electron.BrowserWindow({ show: true, width: 600, height: 400 });
  const view = new import_electron.WebContentsView();
  win.contentView.addChildView(view);
  view.setBounds({ x: 0, y: 0, width: 600, height: 400 });
  const parked = new import_electron.BrowserWindow({ show: false, width: 600, height: 400 });
  const loading = view.webContents.loadURL(`http://127.0.0.1:${port}/`);
  setTimeout(() => act(view, win, parked), ACT_AFTER_MS);
  let result;
  try {
    await loading;
    result = { scenario: name, action: actionDescription, loadURL: "resolved", rejection: null };
  } catch (error) {
    result = { scenario: name, action: actionDescription, loadURL: "rejected", rejection: readRejection(error) };
  }
  try {
    view.webContents.close();
  } catch {
  }
  parked.destroy();
  win.destroy();
  return result;
}
import_electron.app.whenReady().then(async () => {
  const { server, port } = await slowServer();
  const results = [];
  try {
    results.push(await scenario(
      "window-hidden",
      "win.hide() only \u2014 no stop, no move",
      (_view, win) => win.hide(),
      port
    ));
    results.push(await scenario(
      "load-stopped",
      "webContents.stop() \u2014 what hide() does before hiding",
      (view) => view.webContents.stop(),
      port
    ));
    results.push(await scenario(
      "view-parked",
      "the view moved to another window \u2014 what parking does",
      (view, _win, parked) => parked.contentView.addChildView(view),
      port
    ));
    results.push(await scenario(
      "page-closed",
      "webContents.close() \u2014 what closing the last tab, or the window entirely, does",
      (view) => view.webContents.close(),
      port
    ));
  } finally {
    server.close();
  }
  for (const result of results) {
    console.log(`[park-during-load] ${result.scenario}: loadURL ${result.loadURL}`, result.rejection ?? "");
  }
  const out = (0, import_node_path.join)(__dirname, "park-during-load.report.json");
  (0, import_node_fs.writeFileSync)(out, JSON.stringify({ electron: process.versions.electron, chrome: process.versions.chrome, results }, null, 2));
  console.log(`[park-during-load] report written to ${out}`);
  import_electron.app.quit();
});
import_electron.app.on("window-all-closed", () => {
});
