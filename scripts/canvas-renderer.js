(function () {
  "use strict";

  function toRgba(color) {
    if (!Array.isArray(color) || color.length < 4) return null;
    return (
      "rgba(" +
      Math.floor(255 * color[0]) +
      "," +
      Math.floor(255 * color[1]) +
      "," +
      Math.floor(255 * color[2]) +
      "," +
      color[3] +
      ")"
    );
  }

  function renderBezierPath(canvas) {
    const ctx = canvas.getContext("2d");
    const anchors = JSON.parse(canvas.getAttribute("anchors")) || [];
    if (!anchors.length) return;

    const strokeWidth = parseFloat(canvas.getAttribute("stroke-width")) || 0;
    const strokeColor = JSON.parse(canvas.getAttribute("stroke-color"));
    const fillColor = JSON.parse(canvas.getAttribute("fill-color"));
    const closed = canvas.hasAttribute("closed");

    ctx.save();
    ctx.beginPath();
    let prev = anchors[0];
    ctx.moveTo(prev[1][0], prev[1][1]);

    for (let i = 1; i < anchors.length; i++) {
      const curr = anchors[i];
      ctx.bezierCurveTo(
        prev[2][0], prev[2][1],
        curr[0][0], curr[0][1],
        curr[1][0], curr[1][1]
      );
      prev = curr;
    }

    if (closed) {
      const first = anchors[0];
      ctx.bezierCurveTo(
        prev[2][0], prev[2][1],
        first[0][0], first[0][1],
        first[1][0], first[1][1]
      );
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const fillStyle = toRgba(fillColor);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }

    const strokeStyle = toRgba(strokeColor);
    if (strokeStyle && strokeWidth > 0) {
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = strokeStyle;
      ctx.stroke();
    }

    ctx.restore();
  }

  function getLineEndPoints(slope, width, height, xAdj, yAdj) {
    switch (slope) {
      case "vertical":
        return { start: { x: 0.5 * width, y: 0 }, end: { x: 0.5 * width, y: height } };
      case "horizontal":
        return { start: { x: 0, y: 0.5 * height }, end: { x: width, y: 0.5 * height } };
      default:
        return slope > 0
          ? { start: { x: xAdj, y: yAdj }, end: { x: width - xAdj, y: height - yAdj } }
          : { start: { x: xAdj, y: height - yAdj }, end: { x: width - xAdj, y: yAdj } };
    }
  }

  function renderLine(canvas) {
    const ctx = canvas.getContext("2d");
    const strokeWidth = parseFloat(canvas.getAttribute("stroke-width")) || 0;
    const strokeColor = JSON.parse(canvas.getAttribute("stroke-color")) || [0, 0, 0, 0];
    const xAdj = parseFloat(canvas.getAttribute("x-adj")) || 0;
    const yAdj = parseFloat(canvas.getAttribute("y-adj")) || 0;
    const rawSlope = canvas.getAttribute("slope") || "0";
    const slope = isNaN(parseFloat(rawSlope)) ? rawSlope : parseFloat(rawSlope);

    const pts = getLineEndPoints(slope, canvas.width, canvas.height, xAdj, yAdj);
    ctx.save();
    ctx.beginPath();
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = toRgba(strokeColor) || "rgba(0,0,0,0)";
    ctx.moveTo(pts.start.x, pts.start.y);
    ctx.lineTo(pts.end.x, pts.end.y);
    ctx.stroke();
    ctx.restore();
  }

  function initCanvases() {
    document.querySelectorAll('canvas[data-shape="bezierpath"]').forEach(renderBezierPath);
    document.querySelectorAll('canvas[data-shape="line"]').forEach(renderLine);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initCanvases);
  } else {
    initCanvases();
  }
})();
