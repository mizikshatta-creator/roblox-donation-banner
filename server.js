const express = require('express');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const app = express();
const PORT = process.env.PORT || 3000;

const usernameCache = new Map();
const avatarCache = new Map();

function sanitizeHex(raw) {
  const clean = String(raw || 'E11D48').replace(/[^0-9a-fA-F]/g, '');
  return clean.length === 6 ? clean : 'E11D48';
}

function hexToRgb(hex) {
  const n = parseInt(hex, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function formatAmount(amount) {
  const n = Number(amount) || 0;
  return n.toLocaleString('en-US');
}

async function getUsername(userId) {
  if (!userId) return 'player';
  const cached = usernameCache.get(userId);
  if (cached && Date.now() - cached.ts < 1000 * 60 * 60) return cached.name;

  try {
    const res = await fetch(`https://users.roblox.com/v1/users/${userId}`);
    if (res.ok) {
      const data = await res.json();
      const name = data.name || `user_${userId}`;
      usernameCache.set(userId, { name, ts: Date.now() });
      return name;
    }
  } catch (_) {}
  return `user_${userId}`;
}

async function getAvatar(userId) {
  const fallback = createCanvas(180, 180);
  const fctx = fallback.getContext('2d');
  fctx.fillStyle = '#1f2937';
  fctx.fillRect(0, 0, 180, 180);
  if (!userId) return fallback;

  const cached = avatarCache.get(userId);
  if (cached && Date.now() - cached.ts < 1000 * 60 * 30) return cached.img;

  try {
    const thumbRes = await fetch(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=180x180&format=Png&isCircular=false`
    );
    if (thumbRes.ok) {
      const thumbJson = await thumbRes.json();
      const url = thumbJson?.data?.[0]?.imageUrl;
      if (url) {
        const img = await loadImage(url);
        avatarCache.set(userId, { img, ts: Date.now() });
        return img;
      }
    }
  } catch (_) {}
  return fallback;
}

function drawCircleAvatar(ctx, img, cx, cy, radius, ringColor) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = ringColor;
  ctx.stroke();
  ctx.restore();
}

function drawOutlinedText(ctx, text, x, y, font, fill, stroke, align = 'center', outlineWidth = 8) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = outlineWidth;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawRobuxDiamond(ctx, cx, cy, size, fillColor) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#111827';
  const hole = size * 0.28;
  ctx.fillRect(-hole / 2, -hole / 2, hole, hole);
  ctx.restore();
}

app.get('/donation-banner', async (req, res) => {
  try {
    const donorId = Number(req.query.donor) || 0;
    const raiserId = Number(req.query.raiser) || 0;
    const amount = req.query.amount
