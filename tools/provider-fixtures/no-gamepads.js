// Inject only in opt-in Playwright sessions on hosts without a working
// peripheral service. Babylon subscribes as well as polling, and either
// route alone can start Chromium's native probe before the first paint.
(() => {
  Object.defineProperty(Navigator.prototype, "getGamepads", { value: () => [] });
  const on = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...args) {
    if (type !== "gamepadconnected" && type !== "gamepaddisconnected")
      return on.call(this, type, ...args);
  };
})();
