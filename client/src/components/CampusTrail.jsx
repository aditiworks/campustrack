import React, { useEffect, useRef } from "react";
import { pointAlongPath } from "../mapGeometry.js";

export default function CampusTrail({ legs }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const scale = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const context = canvas.getContext("2d");
      context.scale(scale, scale);
      const pixel = ([x, y]) => [(x * width) / 100, (y * height) / 100];

      for (const points of legs) {
        if (points.length < 2) continue;
        context.beginPath();
        context.moveTo(...pixel(points[0]));
        for (const point of points.slice(1)) context.lineTo(...pixel(point));
        context.lineJoin = "round";
        context.lineCap = "round";
        context.strokeStyle = "rgba(255,255,255,0.95)";
        context.lineWidth = 8;
        context.setLineDash([]);
        context.stroke();
        context.strokeStyle = "#1765b5";
        context.lineWidth = 4;
        context.setLineDash([8, 5]);
        context.stroke();

        const [x, y] = pixel(pointAlongPath(points, 0.6));
        const [beforeX, beforeY] = pixel(pointAlongPath(points, 0.58));
        const [afterX, afterY] = pixel(pointAlongPath(points, 0.62));
        context.save();
        context.translate(x, y);
        context.rotate(Math.atan2(afterY - beforeY, afterX - beforeX));
        context.setLineDash([]);
        context.beginPath();
        context.moveTo(7, 0);
        context.lineTo(-4, -5);
        context.lineTo(-4, 5);
        context.closePath();
        context.fillStyle = "#1765b5";
        context.strokeStyle = "#fff";
        context.lineWidth = 1.5;
        context.fill();
        context.stroke();
        context.restore();
      }
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    draw();
    return () => observer.disconnect();
  }, [legs]);

  return <canvas ref={canvasRef} className="campus-route" aria-hidden="true" />;
}
