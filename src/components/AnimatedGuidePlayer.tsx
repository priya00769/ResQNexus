import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Pause, Play, RotateCcw, SkipBack, SkipForward} from 'lucide-react';
import type {GuideChapter, GuideVideo} from '../lib/guideContent.ts';

interface AnimatedGuidePlayerProps {
  video: GuideVideo;
  onComplete?: () => void;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPhoneFrame(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  headerText: string,
  headerColor: string
) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#0f172a';
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 24);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 24);
  ctx.stroke();

  // Screen interior
  const sx = cx - w / 2 + 10;
  const sy = cy - h / 2 + 10;
  const sw = w - 20;
  const sh = h - 20;
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, sx, sy, sw, sh, 16);
  ctx.fill();

  // Header bar inside phone
  ctx.fillStyle = headerColor;
  roundRect(ctx, sx, sy, sw, 36, 12);
  ctx.fill();
  ctx.fillRect(sx, sy + 20, sw, 16);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(headerText, cx, sy + 23);

  return {sx, sy, sw, sh};
}

function drawTapRing(ctx: CanvasRenderingContext2D, x: number, y: number, p: number) {
  const pulse = (p * 1.8) % 1;
  ctx.strokeStyle = `rgba(255, 255, 255, ${1 - pulse})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 10 + pulse * 26, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawSatellite(ctx: CanvasRenderingContext2D, x: number, y: number, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-26, -6, 18, 12);
  ctx.fillRect(8, -6, 18, 12);
  ctx.fillStyle = '#e2e8f0';
  roundRect(ctx, -9, -10, 18, 20, 4);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-26, -6, 18, 12);
  ctx.strokeRect(8, -6, 18, 12);
  ctx.restore();
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: GuideChapter['scene'],
  p: number,
  accent: string
) {
  // Rich clean studio gradient background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < w; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 40; gy < h; gy += 60) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Soft accent spotlight
  const spot = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, w * 0.46);
  spot.addColorStop(0, `${accent}33`);
  spot.addColorStop(1, 'rgba(15,23,42,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  const cx = w / 2;
  const cy = h * 0.48;

  // SCENE GROUP 1: Survivor SOS
  if (scene === 'surv_sos_open') {
    const scr = drawPhoneFrame(ctx, cx, cy, 200, 310, 'ResQnexus Survivor', '#dc2626');
    const items = ['Get Help', 'Map', 'Weather', 'Tools'];
    items.forEach((label, i) => {
      const by = scr.sy + 54 + i * 50;
      const active = i === 0;
      ctx.fillStyle = active ? '#fee2e2' : '#ffffff';
      roundRect(ctx, scr.sx + 14, by, scr.sw - 28, 38, 10);
      ctx.fill();
      ctx.strokeStyle = active ? '#dc2626' : '#cbd5e1';
      ctx.lineWidth = active ? 2.5 : 1;
      ctx.stroke();
      ctx.fillStyle = active ? '#991b1b' : '#334155';
      ctx.font = active ? 'bold 13px "DM Sans", sans-serif' : '12px "DM Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, scr.sx + 28, by + 23);
    });
    drawTapRing(ctx, cx + 48, scr.sy + 73, p);
    return;
  }

  if (scene === 'surv_sos_gps') {
    drawSatellite(ctx, w * 0.28 + Math.sin(p * Math.PI) * 35, 68, 0.25);
    drawSatellite(ctx, w * 0.72 - Math.sin(p * Math.PI) * 30, 74, -0.25);

    // Beams down to phone
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = `rgba(52, 211, 153, ${0.45 + 0.4 * Math.sin(p * 12)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.28 + Math.sin(p * Math.PI) * 35, 80);
    ctx.lineTo(cx, cy);
    ctx.moveTo(w * 0.72 - Math.sin(p * Math.PI) * 30, 86);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    const scr = drawPhoneFrame(ctx, cx, cy + 16, 200, 260, 'GPS Location', '#059669');
    // Radar rings inside phone
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 2;
    const rr = 18 + ((p * 60) % 52);
    ctx.beginPath();
    ctx.arc(cx, scr.sy + 122, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#059669';
    ctx.beginPath();
    ctx.arc(cx, scr.sy + 122, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 12px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GPS LOCKED ✓', cx, scr.sy + 205);
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#475569';
    ctx.fillText('No Internet Needed', cx, scr.sy + 225);
    return;
  }

  if (scene === 'surv_sos_send') {
    const scr = drawPhoneFrame(ctx, cx, cy, 200, 310, 'Emergency Alert', '#dc2626');
    const types = ['Boat', 'Cyclone', 'Medical', 'Flood'];
    types.forEach((t, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const bx = scr.sx + 14 + col * 82;
      const by = scr.sy + 54 + row * 40;
      const selected = i === 0;
      ctx.fillStyle = selected ? '#1e293b' : '#e2e8f0';
      roundRect(ctx, bx, by, 72, 30, 8);
      ctx.fill();
      ctx.fillStyle = selected ? '#ffffff' : '#334155';
      ctx.font = 'bold 11px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t, bx + 36, by + 19);
    });

    const scale = 1 + Math.sin(p * 10) * 0.04;
    ctx.save();
    ctx.translate(cx, scr.sy + 204);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SEND SOS', 0, 6);
    ctx.restore();
    drawTapRing(ctx, cx + 10, scr.sy + 210, p);
    return;
  }

  if (scene === 'surv_sos_notify') {
    const targets = [
      {x: w * 0.18, y: h * 0.28, label: 'Hospital', color: '#ef4444', code: 'H'},
      {x: w * 0.82, y: h * 0.28, label: 'Police', color: '#3b82f6', code: 'P'},
      {x: w * 0.18, y: h * 0.72, label: 'Fire Station', color: '#f97316', code: 'F'},
      {x: w * 0.82, y: h * 0.72, label: 'Rescue Team', color: '#10b981', code: 'R'},
    ];
    targets.forEach((t, i) => {
      const progress = Math.max(0, Math.min(1, p * 1.5 - i * 0.15));
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + (t.x - cx) * progress, cy + (t.y - cy) * progress);
      ctx.stroke();

      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.code, t.x, t.y + 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px "DM Sans", sans-serif';
      ctx.fillText(t.label, t.x, t.y + 46);
    });

    // Center pulsing SOS
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOS SENT', cx, cy + 5);
    return;
  }

  // SCENE GROUP 2: Offline Report
  if (scene === 'surv_off_no_net') {
    const scr = drawPhoneFrame(ctx, cx, cy, 200, 300, 'Offline Mode', '#d97706');
    // Crossed signal bars
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(cx - 34 + i * 18, scr.sy + 125 - i * 12, 12, 24 + i * 12);
    }
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 42, scr.sy + 78);
    ctx.lineTo(cx + 42, scr.sy + 156);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('No Internet? OK!', cx, scr.sy + 195);
    ctx.fillStyle = '#059669';
    ctx.font = 'bold 11px "DM Sans", sans-serif';
    ctx.fillText('App Still Works ✓', cx, scr.sy + 216);
    return;
  }

  if (scene === 'surv_off_form') {
    const scr = drawPhoneFrame(ctx, cx, cy, 220, 310, 'Report a Problem', '#0f172a');
    const fields = ['Engine stopped 8 nm out', 'Boat: Sea Star (4 crew)', 'Waves rising, need tow'];
    fields.forEach((txt, i) => {
      const fy = scr.sy + 56 + i * 52;
      ctx.fillStyle = '#e2e8f0';
      roundRect(ctx, scr.sx + 14, fy, scr.sw - 28, 36, 8);
      ctx.fill();
      const shown = txt.slice(0, Math.max(3, Math.floor(txt.length * Math.min(1, p * 1.6 - i * 0.25))));
      ctx.fillStyle = '#0f172a';
      ctx.font = '11px "DM Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(shown, scr.sx + 24, fy + 22);
    });
    ctx.fillStyle = '#dc2626';
    roundRect(ctx, scr.sx + 14, scr.sy + 224, scr.sw - 28, 38, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Save Report Offline', cx, scr.sy + 247);
    return;
  }

  if (scene === 'surv_off_save') {
    const scr = drawPhoneFrame(ctx, w * 0.36, cy, 180, 270, 'Saved Queue', '#d97706');
    ctx.fillStyle = '#fef3c7';
    roundRect(ctx, scr.sx + 14, scr.sy + 68, scr.sw - 28, 72, 10);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#92400e';
    ctx.font = 'bold 11px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('1 Report Saved', w * 0.36, scr.sy + 100);
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('GPS + Details Locked', w * 0.36, scr.sy + 120);

    // Moving compact packet box
    const px = w * 0.45 + p * (w * 0.25);
    ctx.fillStyle = '#38bdf8';
    roundRect(ctx, px - 42, cy - 22, 84, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('16-BYTE', px, cy + 4);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.fillText('Packed Safely', w * 0.72, cy + 56);
    return;
  }

  if (scene === 'surv_off_send') {
    drawSatellite(ctx, cx, 78, Math.sin(p * Math.PI) * 0.15);
    const leftX = w * 0.22;
    const rightX = w * 0.78;
    const yBase = h * 0.64;

    ctx.fillStyle = '#dc2626';
    roundRect(ctx, leftX - 48, yBase - 34, 96, 68, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Survivor', leftX, yBase + 4);

    ctx.fillStyle = '#0284c7';
    roundRect(ctx, rightX - 48, yBase - 34, 96, 68, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText('Rescuer', rightX, yBase + 4);

    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(leftX, yBase - 34);
    ctx.lineTo(cx, 92);
    ctx.lineTo(rightX, yBase - 34);
    ctx.stroke();
    ctx.setLineDash([]);

    // Packet dot traveling along arc
    const t = p;
    const bx = t < 0.5 ? leftX + (cx - leftX) * (t * 2) : cx + (rightX - cx) * ((t - 0.5) * 2);
    const by = t < 0.5 ? yBase - 34 + (92 - (yBase - 34)) * (t * 2) : 92 + (yBase - 34 - 92) * ((t - 0.5) * 2);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.fillText('Delivered Automatically ✓', cx, h * 0.78);
    return;
  }

  // SCENE GROUP 3: Weather & Map
  if (scene === 'surv_wx_layers' || scene === 'surv_wx_wind') {
    const mapX = w * 0.14;
    const mapY = h * 0.18;
    const mapW = w * 0.72;
    const mapH = h * 0.62;
    const g = ctx.createLinearGradient(mapX, mapY, mapX + mapW, mapY + mapH);
    g.addColorStop(0, '#0ea5e9');
    g.addColorStop(0.4, '#22c55e');
    g.addColorStop(0.7, '#eab308');
    g.addColorStop(1, '#ef4444');
    ctx.fillStyle = g;
    roundRect(ctx, mapX, mapY, mapW, mapH, 16);
    ctx.fill();

    // Moving wind streamlines
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 10; i++) {
      const ly = mapY + 28 + i * 21;
      const lx = mapX + (((p * 300 + i * 70) % (mapW - 60)));
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(lx + 24, ly - 8, lx + 48, ly);
      ctx.stroke();
    }

    // Layer buttons across bottom of map
    const tags = ['Wind', 'Rain', 'Thunder', 'Heat', 'Cyclone'];
    tags.forEach((tag, i) => {
      const tx = mapX + 18 + i * 96;
      const ty = mapY + mapH - 42;
      const act = i === Math.floor(p * tags.length) % tags.length;
      ctx.fillStyle = act ? '#0f172a' : 'rgba(15,23,42,0.55)';
      roundRect(ctx, tx, ty, 84, 28, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tag, tx + 42, ty + 18);
    });
    return;
  }

  if (scene === 'surv_wx_cache') {
    const scr = drawPhoneFrame(ctx, cx, cy, 220, 290, 'Saved Forecast', '#0284c7');
    ctx.fillStyle = '#e0f2fe';
    roundRect(ctx, scr.sx + 16, scr.sy + 58, scr.sw - 32, 92, 12);
    ctx.fill();
    ctx.fillStyle = '#0369a1';
    ctx.font = 'bold 14px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('48h + 7-Day Ready', cx, scr.sy + 96);
    ctx.fillStyle = '#0f172a';
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.fillText('14 Layers Cached', cx, scr.sy + 122);
    ctx.fillStyle = '#059669';
    ctx.font = 'bold 12px "DM Sans", sans-serif';
    ctx.fillText('Viewable Offline ✓', cx, scr.sy + 195);
    return;
  }

  if (scene === 'surv_wx_stations' || scene === 'res_map_ring' || scene === 'res_map_expand' || scene === 'res_map_offline') {
    const rMax = scene === 'res_map_expand' ? 60 + p * 95 : 105;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 2.5;
    [0.35, 0.68, 1].forEach((m) => {
      ctx.beginPath();
      ctx.arc(cx, cy, rMax * m, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();

    const pins = [
      {dx: -70, dy: -40, color: '#ef4444', txt: 'H'},
      {dx: 82, dy: -22, color: '#3b82f6', txt: 'P'},
      {dx: 12, dy: 76, color: '#f97316', txt: 'F'},
    ];
    pins.forEach((pin) => {
      ctx.fillStyle = pin.color;
      ctx.beginPath();
      ctx.arc(cx + pin.dx, cy + pin.dy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pin.txt, cx + pin.dx, cy + pin.dy + 5);
    });

    if (scene === 'res_map_expand') {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 14px "JetBrains Mono", monospace';
      ctx.fillText(`${Math.round(5 + p * 95)} km Search Radius`, cx, h - 38);
    }
    return;
  }

  // SCENE GROUP 4: Rescuer Flow
  if (scene === 'res_start_unit') {
    const scr = drawPhoneFrame(ctx, cx, cy, 220, 300, 'Add Your Team', '#0284c7');
    ['Team: CG-BOAT-1', 'Agency: Coast Guard', 'Type: Patrol Boat'].forEach((line, i) => {
      ctx.fillStyle = '#e2e8f0';
      roundRect(ctx, scr.sx + 16, scr.sy + 60 + i * 50, scr.sw - 32, 36, 8);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 11px "DM Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(line, scr.sx + 26, scr.sy + 82 + i * 50);
    });
    ctx.fillStyle = '#0284c7';
    roundRect(ctx, scr.sx + 16, scr.sy + 216, scr.sw - 32, 38, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Check In Team', cx, scr.sy + 240);
    return;
  }

  if (scene === 'res_start_duty') {
    const on = p > 0.35;
    ctx.fillStyle = on ? '#059669' : '#475569';
    roundRect(ctx, cx - 105, cy - 38, 210, 76, 38);
    ctx.fill();
    const knobX = on ? cx + 64 : cx - 64;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(knobX, cy, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(on ? 'ON DUTY ✓' : 'OFF DUTY', cx, cy + 72);
    return;
  }

  if (scene === 'res_start_inbox' || scene === 'res_start_accept') {
    const scr = drawPhoneFrame(ctx, cx, cy, 240, 300, 'Rescue Requests', '#0284c7');
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, scr.sx + 14, scr.sy + 54, scr.sw - 28, 148, 12);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 12px "DM Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Fishing Boat (4 crew)', scr.sx + 26, scr.sy + 82);
    ctx.fillStyle = '#64748b';
    ctx.font = '11px "DM Sans", sans-serif';
    ctx.fillText('6.2 nm East · Engine Stopped', scr.sx + 26, scr.sy + 104);

    ctx.fillStyle = scene === 'res_start_accept' && p > 0.5 ? '#059669' : '#0284c7';
    roundRect(ctx, scr.sx + 26, scr.sy + 132, scr.sw - 52, 42, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      scene === 'res_start_accept' && p > 0.5 ? 'Accepted! Help Notified ✓' : 'Accept Rescue',
      cx,
      scr.sy + 157
    );
    if (scene === 'res_start_accept') {
      drawTapRing(ctx, cx, scr.sy + 152, p);
    }
    return;
  }

  // Details, Distance, Chat, Safe, Directions
  const badgeText =
    scene === 'res_det_info'
      ? 'Boat · Hull · Crew · Medical'
      : scene === 'res_det_dist'
      ? '6.2 nm · Bearing 085° East →'
      : scene === 'res_det_chat'
      ? '“Patrol Boat 12 min out. Ch 16!”'
      : scene === 'res_det_safe'
      ? 'Everyone Marked Safe ✓'
      : 'Road Directions Ready →';
  ctx.fillStyle = scene === 'res_det_safe' ? '#059669' : '#0284c7';
  roundRect(ctx, cx - 190, cy - 52, 380, 104, 18);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, cx, cy + 7);
}

export const AnimatedGuidePlayer: React.FC<AnimatedGuidePlayerProps> = ({video, onComplete}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0); // 0..1 within current chapter
  const [speed, setSpeed] = useState<1 | 1.5>(1);

  const chapter = video.chapters[chapterIdx] ?? video.chapters[0];
  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  // Reset cleanly whenever video switches
  useEffect(() => {
    setChapterIdx(0);
    setProgress(0);
    setPlaying(!prefersReducedMotion);
  }, [video.id, prefersReducedMotion]);

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.1, (now - lastTs) / 1000) * speed;
      lastTs = now;

      if (playing && !prefersReducedMotion) {
        setProgress((prev) => {
          const next = prev + dtSec / chapter.durationSec;
          if (next >= 1) {
            if (chapterIdx < video.chapters.length - 1) {
              setChapterIdx((idx) => idx + 1);
              return 0;
            }
            setPlaying(false);
            onComplete?.();
            return 1;
          }
          return next;
        });
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [chapter.durationSec, chapterIdx, onComplete, playing, prefersReducedMotion, speed, video.chapters.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawScene(ctx, canvas.width, canvas.height, chapter.scene, prefersReducedMotion ? 0.65 : progress, video.accent);
  }, [chapter.scene, prefersReducedMotion, progress, video.accent]);

  const totalProgressPct =
    ((chapterIdx + progress) / Math.max(1, video.chapters.length)) * 100;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900">
      {/* 16:9 Animated Stage */}
      <div className="relative bg-slate-950 aspect-video w-full">
        <canvas
          ref={canvasRef}
          width={760}
          height={428}
          className="h-full w-full block"
          aria-label={`${video.title} — ${chapter.title}`}
        />

        {/* Clear Top Chapter Label */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          <span className="rounded-lg bg-slate-950/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs">
            {chapter.title}
          </span>
          <span className="rounded-lg bg-slate-950/80 px-2.5 py-1 text-xs font-mono text-slate-200 tabular-nums backdrop-blur-xs">
            Step {chapterIdx + 1} / {video.chapters.length}
          </span>
        </div>

        {/* High-Contrast Caption Scrim at Bottom */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-4 sm:px-6 pt-8 pb-4">
          <p className="text-sm sm:text-base font-medium text-white leading-snug text-center max-w-2xl mx-auto">
            {chapter.caption}
          </p>
        </div>
      </div>

      {/* Simple Timeline Progress Bar */}
      <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full transition-[width] duration-100"
          style={{width: `${Math.min(100, totalProgressPct)}%`, backgroundColor: video.accent}}
        />
      </div>

      {/* Player Controls */}
      <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!playing && chapterIdx === video.chapters.length - 1 && progress >= 0.99) {
                setChapterIdx(0);
                setProgress(0);
              }
              setPlaying((p) => !p);
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
          >
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            aria-label="Previous step"
            disabled={chapterIdx === 0}
            onClick={() => {
              setChapterIdx((i) => Math.max(0, i - 1));
              setProgress(0);
            }}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next step"
            disabled={chapterIdx >= video.chapters.length - 1}
            onClick={() => {
              setChapterIdx((i) => Math.min(video.chapters.length - 1, i + 1));
              setProgress(0);
            }}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <SkipForward className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Replay video"
            onClick={() => {
              setChapterIdx(0);
              setProgress(0);
              setPlaying(true);
            }}
            className="min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Replay
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
          className="min-h-[40px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
        >
          Speed: {speed}x
        </button>
      </div>

      {/* Clickable Chapter Steps */}
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {video.chapters.map((ch, idx) => {
          const active = idx === chapterIdx;
          return (
            <button
              key={ch.title}
              type="button"
              onClick={() => {
                setChapterIdx(idx);
                setProgress(0);
                setPlaying(true);
              }}
              className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-sky-400 dark:bg-sky-600'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-200'
              }`}
            >
              <div className="text-xs font-bold truncate">{ch.title}</div>
              <div className={`mt-0.5 text-[11px] line-clamp-1 ${active ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                {ch.caption}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
