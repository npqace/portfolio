const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

function onNextFrame(update) {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(); });
  };
}

// Highlight the menu item for the section being read.
const layers = [...document.querySelectorAll("[data-layer]")]
  .map(link => ({ link, section: document.querySelector(link.hash) }))
  .filter(({ section }) => section);
if (layers.length) {
  const update = onNextFrame(() => {
    let current = null;
    let deepest = -Infinity;
    for (const layer of layers) {
      const { top } = layer.section.getBoundingClientRect();
      if (top <= innerHeight * .4 && top >= deepest) { current = layer; deepest = top; }
    }
    if (innerHeight + scrollY >= root.scrollHeight - 4) current = layers.at(-1);
    if (!current && layers[0].link.closest(".layers")) current = layers[0];
    for (const { link, section } of layers) {
      const inGroup = link.dataset.layer === "group" && section.contains(current?.section ?? null);
      if (section === current?.section || inGroup) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  });
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
}

// Homepage: one line runs behind each stop and draws itself as you scroll.
const world = document.querySelector(".world");
if (world) {
  const svg = world.querySelector(".world-line");
  const path = svg.querySelector("path");
  const stops = [...world.querySelectorAll("[data-stop]")];
  let length = 0;
  let marks = [];

  // Layout position without transforms, so moving items don't bend the line.
  function place(element) {
    let x = 0;
    let y = 0;
    for (let node = element; node && node !== world; node = node.offsetParent) { x += node.offsetLeft; y += node.offsetTop; }
    return { x, y };
  }

  function layout() {
    const strip = world.querySelector(".screens");
    const scrolls = strip.scrollWidth > strip.clientWidth + 4;
    const points = stops
      // On phones the screens sit in their own sideways strip.
      .filter(stop => !(scrolls && strip.contains(stop)))
      .map(stop => {
        const [across, down] = stop.dataset.stop.split(" ").map(Number);
        const { x, y } = place(stop);
        return [x + stop.offsetWidth * across, y + stop.offsetHeight * down];
      });
    let d = `M${points[0].join(" ")}`;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      if (Math.abs(by - ay) < Math.abs(bx - ax) * .6) d += `C${(ax + bx) / 2} ${ay} ${(ax + bx) / 2} ${by} ${bx} ${by}`;
      else d += `C${ax} ${ay + (by - ay) * .55} ${bx} ${by - (by - ay) * .55} ${bx} ${by}`;
    }
    path.setAttribute("d", d);
    length = path.getTotalLength();
    // Furthest point reached at each step, so level stretches draw smoothly too.
    let deepest = 0;
    marks = Array.from({ length: 161 }, (_, i) => {
      const at = length * i / 160;
      deepest = Math.max(deepest + .5, path.getPointAtLength(at).y);
      return [deepest, at];
    });
    draw();
  }

  function draw() {
    if (calm.matches) {
      path.style.strokeDasharray = "none";
      return;
    }
    const reach = innerHeight * .72 - world.getBoundingClientRect().top;
    const next = marks.findIndex(([y]) => y > reach);
    let drawn = length;
    if (next === 0) drawn = 0;
    else if (next > 0) {
      const [y0, l0] = marks[next - 1];
      const [y1, l1] = marks[next];
      drawn = l0 + (l1 - l0) * (reach - y0) / (y1 - y0);
    }
    path.style.strokeDasharray = `${drawn} ${length + 10}`;
  }
  addEventListener("scroll", onNextFrame(draw), { passive: true });
  calm.addEventListener("change", draw);
  new ResizeObserver(onNextFrame(layout)).observe(world);

  // Notes and screens can be picked up with a mouse. Nothing depends on it.
  let held = null;
  world.addEventListener("pointerdown", event => {
    const item = event.target.closest(".loose");
    if (!item || event.pointerType !== "mouse" || event.button !== 0) return;
    event.preventDefault();
    held = { item, x: event.pageX, y: event.pageY, dx: Number(item.dataset.dx ?? 0), dy: Number(item.dataset.dy ?? 0) };
    item.setPointerCapture(event.pointerId);
    item.classList.add("is-held");
  });
  world.addEventListener("pointermove", event => {
    if (!held) return;
    held.item.dataset.dx = held.dx + event.pageX - held.x;
    held.item.dataset.dy = held.dy + event.pageY - held.y;
    held.item.style.setProperty("--dx", `${held.item.dataset.dx}px`);
    held.item.style.setProperty("--dy", `${held.item.dataset.dy}px`);
  });
  const release = () => { held?.item.classList.remove("is-held"); held = null; };
  world.addEventListener("pointerup", release);
  world.addEventListener("pointercancel", release);
}
