/* dsh-reading-inbox client — built by scripts/build-client.mjs */
window.__ModuleLoader__.load({
  id: 'dsh-reading-inbox',
  factory: (e) => {
    const module = { exports: {} }
    const exports = module.exports
    const require = e
    var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client.js
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(client_exports);
var import_react = require("react");
var name = "dsh-reading-inbox-client";
var inject = ["slots"];
var ID = "dsh-reading-inbox";
var LABEL = "\u9605\u8BFB\u7BB1";
function ReadLaterIcon(owner = {}) {
  const size = owner.size ?? 16;
  return (0, import_react.createElement)(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true"
    },
    (0, import_react.createElement)("path", { d: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" }),
    (0, import_react.createElement)("path", { d: "M4 5.5v16" }),
    (0, import_react.createElement)("path", { d: "M8 7h8M8 11h6" })
  );
}
function apply(ctx) {
  const slots = ctx.slots;
  slots.inject("sidebar.panellist", () => slots.register({
    name: "sidebar.panellist",
    id: ID,
    order: 2,
    label: () => LABEL
  }, ReadLaterIcon));
  slots.inject("main", () => slots.register({
    name: "main",
    id: ID,
    key: ID,
    order: 2
  }, () => (0, import_react.createElement)("iframe", {
    src: "/dsh-reading-inbox/",
    title: LABEL,
    style: {
      display: "block",
      width: "100%",
      height: "100%",
      border: "0",
      background: "transparent"
    }
  })));
}

    return module.exports
  },
});
