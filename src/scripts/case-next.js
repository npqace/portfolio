const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// The audit: two small click-through apps that count taps.
const test = document.querySelector("[data-test]");
const status = test.querySelector("[data-status]");
const players = [...test.querySelectorAll("[data-player]")].map(element => {
  const score = test.querySelector(`[data-score="${element.dataset.player}"]`);
  return {
    element, score,
    id: element.dataset.player,
    device: element.querySelector("[data-device]"),
    screens: [...element.querySelectorAll("[data-screen]")],
    count: score.querySelector("[data-count]"),
    steps: [...score.querySelectorAll("li")],
    at: 0, taps: 0, run: 0, done: false,
  };
});

function render(player) {
  player.screens.forEach((screen, index) => { screen.hidden = index !== player.at; });
  player.count.textContent = player.taps;
  player.count.nextSibling.textContent = player.taps === 1 ? " tap" : " taps";
  player.steps.forEach((step, index) => step.classList.toggle("is-done", index < player.at));
  player.score.classList.toggle("is-finished", player.done);
}

function finish(player) {
  const other = players.find(item => item !== player);
  if (other.done) {
    const [before, after] = players;
    const shortest = before.taps === 4 && after.taps === 2;
    status.textContent = shortest
      ? "Same task, half the taps: four became two."
      : `You took ${before.taps} taps, then ${after.taps}. The shortest route went from four to two.`;
  } else {
    status.textContent = player.id === "old" ? "You made it. Now try the redesign." : "That’s it. Now try the original.";
  }
}

function advance(player, byPerson) {
  const hadFocus = player.device.contains(document.activeElement);
  player.taps += 1;
  player.at += 1;
  player.done = player.at === player.screens.length - 1;
  player.device.classList.remove("is-hinting");
  render(player);
  if (player.done) finish(player);
  else status.textContent = "";
  if (byPerson && hadFocus) {
    (player.screens[player.at].querySelector("[data-spot]") ?? player.score.querySelector("[data-reset]")).focus({ preventScroll: true });
  }
}

function reset(player) {
  player.run += 1;
  Object.assign(player, { at: 0, taps: 0, done: false });
  player.device.classList.remove("is-hinting");
  status.textContent = "";
  render(player);
}

// Small targets get a 44 px reach, since the phones are shown below life size.
function hits(player, event) {
  if (event.target.closest("[data-spot]")) return true;
  const box = player.screens[player.at].querySelector("[data-spot]").getBoundingClientRect();
  const x = Math.max(22, box.width / 2);
  const y = Math.max(22, box.height / 2);
  return Math.abs(event.clientX - box.left - box.width / 2) <= x && Math.abs(event.clientY - box.top - box.height / 2) <= y;
}

for (const player of players) {
  player.device.addEventListener("click", event => {
    if (player.done) return;
    player.run += 1;
    if (hits(player, event)) return advance(player, true);
    // A miss still costs a tap, just as it would on a phone.
    player.taps += 1;
    render(player);
    player.device.classList.add("is-hinting");
    status.textContent = "That doesn’t lead to the chat. Try the gold outline.";
  });
  player.score.querySelector("[data-reset]").addEventListener("click", () => reset(player));
  player.score.querySelector("[data-show]").addEventListener("click", async () => {
    reset(player);
    const run = player.run;
    while (!player.done) {
      player.device.classList.add("is-hinting");
      await wait(950);
      if (run !== player.run) return;
      advance(player, false);
      await wait(350);
      if (run !== player.run) return;
    }
  });
  player.score.querySelector(".nx-controls").hidden = false;
  render(player);
}

// Wipe between stacked images.
for (const wipe of document.querySelectorAll("[data-wipe]")) {
  const images = [...wipe.querySelectorAll("img")];
  const line = wipe.querySelector(".nx-wipe-line");
  const direct = "direct" in wipe.dataset;
  const root = direct ? wipe : wipe.closest(".nx-finding");
  const range = root.querySelector("input");
  const stages = [...root.querySelectorAll("[data-stage]")];
  const update = () => {
    const value = Number(range.value);
    let edge = 0;
    images.forEach((image, index) => {
      if (!index) return;
      // Direct: the original stays left of the handle. Otherwise the next stage arrives from the left.
      const part = direct ? value : Math.min(1, Math.max(0, value - index + 1));
      image.style.clipPath = direct ? `inset(0 0 0 ${part * 100}%)` : `inset(0 ${(1 - part) * 100}% 0 0)`;
      if (part > 0 && part < 1) edge = part;
    });
    line.style.left = `${edge * 100}%`;
    line.hidden = !edge;
    stages.forEach((stage, index) => stage.toggleAttribute("data-current", index === Math.round(value)));
    if (stages.length) range.setAttribute("aria-valuetext", stages[Math.round(value)].textContent);
    else range.setAttribute("aria-valuetext", `${Math.round(value * 100)}% original`);
  };
  range.addEventListener("input", update);
  let frame = 0;
  range.addEventListener("pointerdown", () => cancelAnimationFrame(frame));
  stages.forEach(stage => stage.addEventListener("click", () => {
    const from = Number(range.value);
    const to = Number(stage.dataset.stage);
    const start = performance.now();
    cancelAnimationFrame(frame);
    const move = now => {
      const t = calm.matches ? 1 : Math.min(1, (now - start) / 650);
      range.value = from + (to - from) * (1 - (1 - t) ** 3);
      update();
      if (t < 1) frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
  }));
  update();
}

// One thin line runs through the screens in a band.
for (const band of document.querySelectorAll("[data-line]")) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("class", "nx-line");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("pathLength", "1");
  svg.append(path);
  band.prepend(svg);
  new ResizeObserver(() => {
    const box = band.getBoundingClientRect();
    const points = [...band.querySelectorAll("[data-stop]")].map(stop => {
      const rect = stop.getBoundingClientRect();
      return [rect.left - box.left + rect.width / 2, rect.top - box.top + rect.height / 2];
    });
    points.unshift([-20, points[0][1] - 140]);
    points.push([box.width + 20, points.at(-1)[1] + 120]);
    path.setAttribute("d", points.reduce((d, [x, y], index) => {
      if (!index) return `M${x} ${y}`;
      const [px, py] = points[index - 1];
      const middle = (px + x) / 2;
      return Math.abs(x - px) > 40 ? `${d}C${middle} ${py} ${middle} ${y} ${x} ${y}` : `${d}L${x} ${y}`;
    }, ""));
  }).observe(band);
}

const seen = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) if (isIntersecting) { target.classList.add("is-in"); seen.unobserve(target); }
}, { threshold: .35 });
document.querySelectorAll("[data-inview]").forEach(element => seen.observe(element));

// Keep the current chapter visible when the chapter bar scrolls sideways.
const bar = document.querySelector(".nx-nav > div");
new MutationObserver(() => {
  const link = bar.querySelector("[aria-current]");
  if (link) bar.scrollTo({ left: link.offsetLeft - bar.offsetLeft - 24, behavior: calm.matches ? "auto" : "smooth" });
}).observe(bar, { subtree: true, attributeFilter: ["aria-current"] });

// More of the journey: scrolling down moves sideways through the screens first.
// Small or touch screens, and people who prefer less motion, get a normal sideways strip.
const rest = document.querySelector(".nx-rest");
const strip = rest.querySelector(".nx-strip");
const track = rest.querySelector(".nx-track");
const roomy = matchMedia("(width >= 900px) and (height >= 600px) and (hover: hover) and (pointer: fine)");
const pinned = () => rest.classList.contains("is-pinned");
const clamp = value => Math.min(1, Math.max(0, value));
let travel = 1;
let pinTop = 0;
// Scrolling through the pinned stretch covers the screens from `from` to `to`. Dragging can change either end.
let from = 0;
let to = 1;
// While someone drags, the screens follow the pointer and ignore the page's own scrolling.
let held = null;
let glide = 0;

const stretch = () => (to - from) * travel;
const scrolled = () => pinTop - rest.getBoundingClientRect().top;

function slide() {
  if (!pinned() || held !== null) return;
  const passed = scrolled();
  // Once the section is out of sight, the next visit starts from the first screen again.
  if (pinTop - passed > innerHeight && from) setStretch(0, to);
  const share = stretch() ? clamp(passed / stretch()) : Number(passed > 0);
  rest.style.setProperty("--progress", from + (to - from) * share);
}

function setStretch(nextFrom, nextTo) {
  from = nextFrom;
  to = nextTo;
  rest.style.setProperty("--stretch", `${stretch()}px`);
}

function measure() {
  rest.classList.toggle("is-pinned", roomy.matches && !calm.matches);
  if (!pinned()) return;
  pinTop = document.querySelector(".mast").offsetHeight + document.querySelector(".nx-nav").offsetHeight;
  rest.style.setProperty("--top", `${pinTop}px`);
  travel = Math.max(1, track.offsetWidth - strip.clientWidth);
  setStretch(from, to);
  strip.scrollLeft = 0;
  slide();
}

addEventListener("scroll", slide, { passive: true });
addEventListener("resize", measure);
// The screens can change size without the window doing so, for example while styles load.
const sizes = new ResizeObserver(measure);
sizes.observe(track);
sizes.observe(strip);
roomy.addEventListener("change", measure);
calm.addEventListener("change", measure);
measure();

const position = () => Number(rest.style.getPropertyValue("--progress"));

// Lines the page up with where the screens are now. The section never moves up or down.
function settle(next) {
  const passed = scrolled();
  if (passed <= 0) {
    // Not locked yet: start the sideways scroll from here. Only the page below shifts, out of view.
    setStretch(Math.min(next, to), to);
    if (next > to) setStretch(next, next);
  } else if (passed >= stretch()) {
    // Already past: change the far end and hold the section where it is on screen.
    const gone = passed - stretch();
    setStretch(Math.min(from, next), next);
    scrollBy({ top: stretch() + gone - scrolled(), behavior: "instant" });
  } else {
    // Locked: the page position is invisible here, so it can follow the drag.
    setStretch(0, 1);
    scrollBy({ top: next * travel - scrolled(), behavior: "instant" });
  }
  slide();
}

function moveBy(distance) {
  if (pinned()) settle(clamp(position() + distance / travel));
  else strip.scrollLeft += distance;
}

function pull(distance) {
  if (!pinned()) {
    strip.scrollLeft += distance;
    return;
  }
  // Past either end the screens follow at a third of the speed, then spring back.
  const beyond = (held <= 0 && distance < 0) || (held >= 1 && distance > 0);
  held += distance / travel / (beyond ? 3 : 1);
  rest.style.setProperty("--progress", held);
}

function letGo(speed) {
  let last = performance.now();
  const step = now => {
    const elapsed = Math.min(40, now - last);
    last = now;
    speed *= .996 ** elapsed;
    const outside = pinned() ? held - clamp(held) : 0;
    if (outside) {
      speed = 0;
      held -= outside * Math.min(1, elapsed / 90);
      if (Math.abs(outside) * travel < 1) held = clamp(held);
      rest.style.setProperty("--progress", held);
    } else pull(speed * elapsed);
    if (Math.abs(speed) > .03 || (pinned() && held !== clamp(held))) glide = requestAnimationFrame(step);
    else stop();
  };
  if (calm.matches) stop();
  else glide = requestAnimationFrame(step);
}

function stop() {
  cancelAnimationFrame(glide);
  glide = 0;
  if (held === null) return;
  const next = clamp(held);
  held = null;
  if (pinned()) settle(next);
}

const view = rest.querySelector(".nx-rest-view");
let pointer = null;
view.addEventListener("pointerdown", event => {
  if (event.pointerType === "touch" || event.button !== 0) return;
  event.preventDefault();
  cancelAnimationFrame(glide);
  if (held === null) held = pinned() ? position() : 0;
  pointer = { id: event.pointerId, x: event.clientX, time: event.timeStamp, speed: 0 };
  view.setPointerCapture(event.pointerId);
  view.classList.add("is-dragging");
});
view.addEventListener("pointermove", event => {
  if (event.pointerId !== pointer?.id) return;
  const distance = pointer.x - event.clientX;
  const elapsed = Math.max(1, event.timeStamp - pointer.time);
  pull(distance);
  Object.assign(pointer, { x: event.clientX, time: event.timeStamp, speed: pointer.speed * .6 + distance / elapsed * .4 });
});
for (const type of ["pointerup", "pointercancel"]) view.addEventListener(type, event => {
  if (event.pointerId !== pointer?.id) return;
  // A pause before letting go means "stop here".
  const speed = event.timeStamp - pointer.time > 80 ? 0 : Math.max(-4, Math.min(4, pointer.speed));
  pointer = null;
  view.classList.remove("is-dragging");
  letGo(speed);
});
// Scrolling takes over from a glide straight away.
addEventListener("wheel", () => { if (glide && !pointer) stop(); }, { passive: true });

strip.addEventListener("keydown", event => {
  const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  moveBy(direction * (track.firstElementChild.offsetWidth + 28));
});
strip.addEventListener("wheel", event => {
  if (!pinned() || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  event.preventDefault();
  moveBy(event.deltaX);
}, { passive: false });
