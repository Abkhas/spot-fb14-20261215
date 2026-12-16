// Drawing primitives shared by the browser renderer and the Node validator.
// A scene is a list of parts; each part holds one op drawn with these functions.
// Pure geometry and canvas calls only: no window, so Node can import it too.

/** The bounding box [x, y, w, h] of an op, before rotation. */
export function opBounds(op) {
  switch (op.k) {
    case 'rect':
    case 'grad':
      return [op.x, op.y, op.w, op.h];
    case 'ellipse':
      return [op.cx - op.rx, op.cy - op.ry, op.rx * 2, op.ry * 2];
    case 'glow':
      return [op.cx - op.r, op.cy - op.r, op.r * 2, op.r * 2];
    case 'line': {
      const xs = op.pts.map((p) => p[0]);
      const ys = op.pts.map((p) => p[1]);
      const pad = (op.width ?? 2) / 2;
      return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2];
    }
    case 'poly': {
      const xs = op.pts.map((p) => p[0]);
      const ys = op.pts.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
    }
    default:
      return [0, 0, 0, 0];
  }
}

/** The centre [x, y] of an op's bounding box, rotation included. */
export function opCenter(op) {
  const [x, y, w, h] = opBounds(op);
  return [x + w / 2, y + h / 2];
}

function withRotation(ctx, op, draw) {
  const angle = op.rot ?? 0;
  if (angle === 0) {
    draw();
    return;
  }
  const [x, y, w, h] = opBounds(op);
  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.translate(-cx, -cy);
  draw();
  ctx.restore();
}

/** Draw one op on a 2D canvas context. */
export function paintOp(ctx, op) {
  ctx.save();
  if (op.alpha !== undefined) ctx.globalAlpha = op.alpha;
  switch (op.k) {
    case 'grad': {
      const gradient =
        op.dir === 'h' ? ctx.createLinearGradient(op.x, op.y, op.x + op.w, op.y) : ctx.createLinearGradient(op.x, op.y, op.x, op.y + op.h);
      gradient.addColorStop(0, op.c0);
      gradient.addColorStop(1, op.c1);
      ctx.fillStyle = gradient;
      ctx.fillRect(op.x, op.y, op.w, op.h);
      break;
    }
    case 'rect':
      withRotation(ctx, op, () => {
        ctx.fillStyle = op.fill;
        if (op.rx) {
          ctx.beginPath();
          ctx.roundRect(op.x, op.y, op.w, op.h, op.rx);
          ctx.fill();
        } else ctx.fillRect(op.x, op.y, op.w, op.h);
      });
      break;
    case 'ellipse':
      withRotation(ctx, op, () => {
        ctx.fillStyle = op.fill;
        ctx.beginPath();
        ctx.ellipse(op.cx, op.cy, Math.max(0.1, op.rx), Math.max(0.1, op.ry), 0, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    case 'glow': {
      const gradient = ctx.createRadialGradient(op.cx, op.cy, 0, op.cx, op.cy, op.r);
      gradient.addColorStop(0, op.c0);
      gradient.addColorStop(1, op.c1);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(op.cx, op.cy, op.r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'poly':
      withRotation(ctx, op, () => {
        ctx.fillStyle = op.fill;
        ctx.beginPath();
        ctx.moveTo(op.pts[0][0], op.pts[0][1]);
        for (let i = 1; i < op.pts.length; i += 1) ctx.lineTo(op.pts[i][0], op.pts[i][1]);
        ctx.closePath();
        ctx.fill();
      });
      break;
    case 'line':
      withRotation(ctx, op, () => {
        ctx.strokeStyle = op.stroke;
        ctx.lineWidth = op.width ?? 2;
        ctx.lineCap = op.cap ?? 'round';
        ctx.beginPath();
        ctx.moveTo(op.pts[0][0], op.pts[0][1]);
        for (let i = 1; i < op.pts.length; i += 1) ctx.lineTo(op.pts[i][0], op.pts[i][1]);
        ctx.stroke();
      });
      break;
    default:
      break;
  }
  ctx.restore();
}

/** Draw a list of parts in order. */
export function paintParts(ctx, parts) {
  for (let i = 0; i < parts.length; i += 1) if (parts[i].op) paintOp(ctx, parts[i].op);
}
