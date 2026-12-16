// A tilted grid of points projected through a perspective camera.
export function mountWave(canvas) {
  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width,
    height,
    columns,
    visible = false;
  let frame,
    last = 0,
    time = 0;
  let x = 0,
    y = 0,
    targetX = 0,
    targetY = 0,
    strength = 0,
    hovering = false;

  function render() {
    ctx.clearRect(0, 0, width, height);
    const radius = Math.min(width * 0.19, 128);
    const tilt = 0.32,
      cos = Math.cos(tilt),
      sin = Math.sin(tilt);
    const focal = height * 5;
    const unit = Math.min(1, width / 520);
    for (let row = 0; row < 42; row++) {
      const v = row / 41;
      const depth = (v - 0.5) * height;
      const blue = `rgb(${37 + v * 63},${95 + v * 80},255)`;
      for (let i = 1; i < columns; i++) {
        const u = i / columns;
        const fade = Math.sin(u * Math.PI) ** 1.65;
        const worldX = (u - 0.5) * width;
        let elevation =
          -height *
          Math.sqrt(fade) *
          (0.18 * Math.sin(10 * u + v * 3.6 - 1.4 - time * 0.78) +
            0.079 * Math.cos(19 * u - v * 2 + time * 0.94));
        let light = 0;
        if (strength > 0.001) {
          // Measure proximity before displacing points so the crest stays stable.
          const scale = focal / (focal - depth * cos - elevation * sin);
          const dx = worldX * scale - x;
          const dy = (depth * sin - elevation * cos) * scale - y;
          const distance = Math.sqrt(dx * dx + dy * dy) / radius;
          light = strength * Math.exp(-2.5 * distance * distance);
          elevation +=
            height *
            light *
            (0.135 + 0.04 * Math.cos(11 * distance - time * 5));
        }
        const scale = focal / (focal - depth * cos - elevation * sin);
        const px = width / 2 + worldX * scale;
        const py = height * 0.51 + (depth * sin - elevation * cos) * scale;
        ctx.globalAlpha = Math.min(1, fade * (0.35 + v * 0.63) + light * 0.65);
        ctx.fillStyle =
          light > 0.04
            ? `rgb(${37 + v * 63 + light * 135},${95 + v * 80 + light * 100},255)`
            : blue;
        ctx.beginPath();
        ctx.arc(
          px,
          py,
          (0.78 + v * 0.42 + light * 0.87) * unit * scale,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }

  function tick(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!reduced.matches) time += dt;
    const ease = reduced.matches ? 1 : 1 - Math.exp(-dt * 12);
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    strength += (Number(hovering) - strength) * ease;
    render();
    frame = reduced.matches ? null : requestAnimationFrame(tick);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && width && !document.hidden)
      frame = requestAnimationFrame(tick);
  }
  function point(event) {
    const box = canvas.getBoundingClientRect();
    targetX = event.clientX - box.left - width / 2;
    targetY = event.clientY - box.top - height * 0.51;
    if (!hovering) {
      x = targetX;
      y = targetY;
    }
    hovering = true;
    if (reduced.matches) refresh();
  }
  function leave() {
    hovering = false;
    if (reduced.matches) refresh();
  }
  canvas.addEventListener("pointermove", point);
  canvas.addEventListener("pointerdown", point);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointercancel", leave);
  canvas.addEventListener("pointerup", (e) => {
    if (e.pointerType === "touch") leave();
  });
  reduced.addEventListener("change", refresh);
  document.addEventListener("visibilitychange", refresh);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) {
      hovering = false;
      strength = 0;
    }
    refresh();
  }).observe(canvas);
  new ResizeObserver(() => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    columns = Math.min(184, Math.round(width / 3.2));
    const ratio = Math.min(2, devicePixelRatio);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    refresh();
  }).observe(canvas);
}
