'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download, X, Check } from 'lucide-react';
import { toyBridge } from '@/lib/toy-bridge';

export interface PosterPayload {
  kind: 'session' | 'checkup';
  title: string;
  subtitle: string;
  stationCode: string;
  cefr: string;
  wpm: number;
  score: number;
  mileageKm: number;
  highlightNote: string;
  dateKey: string;
}

interface PosterModalProps {
  payload: PosterPayload | null;
  onClose: () => void;
}

export function PosterModal({ payload, onClose }: PosterModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!payload || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 720;
    const H = 1040;
    canvas.width = W;
    canvas.height = H;

    ctx.fillStyle = '#F6F2E9';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#144A3E';
    ctx.fillRect(0, 0, W, 210);

    ctx.fillStyle = '#E8A441';
    ctx.fillRect(48, 182, W - 96, 3);

    ctx.fillStyle = '#B8D4CC';
    ctx.font = '600 22px monospace';
    ctx.fillText('YUANLU SOUND EXPRESS · 远路·声音列车', 48, 68);

    ctx.fillStyle = '#FBF7EE';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText(
      payload.kind === 'checkup' ? '环球听力登机牌' : '声途漫游战绩卡',
      48,
      138
    );

    ctx.fillStyle = '#E8A441';
    ctx.font = '600 22px monospace';
    ctx.fillText(payload.dateKey, W - 205, 68);

    ctx.strokeStyle = '#D5CFC2';
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 250, W - 96, 520);

    ctx.fillStyle = '#144A3E';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`${payload.stationCode}  ·  ${payload.cefr}  ·  ${payload.wpm} WPM`, 82, 312);

    ctx.fillStyle = '#171D1C';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(payload.title.slice(0, 18), 82, 378);

    ctx.fillStyle = '#586360';
    ctx.font = '24px sans-serif';
    ctx.fillText(payload.subtitle.slice(0, 32), 82, 424);

    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#C9C2B3';
    ctx.beginPath();
    ctx.moveTo(48, 468);
    ctx.lineTo(W - 48, 468);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#586360';
    ctx.font = '22px sans-serif';
    ctx.fillText(payload.kind === 'checkup' ? '综合耐力评定' : '本班精听得分', 82, 524);
    ctx.fillText('远路累计行程', 392, 524);

    ctx.fillStyle = '#144A3E';
    ctx.font = 'bold 64px monospace';
    ctx.fillText(`${payload.score}`, 82, 598);

    ctx.fillStyle = '#C47617';
    ctx.font = 'bold 54px monospace';
    ctx.fillText(`${payload.mileageKm} km`, 392, 594);

    ctx.fillStyle = '#171D1C';
    ctx.font = '24px sans-serif';
    const maxChars = 24;
    const text = payload.highlightNote;
    for (let line = 0; line < 3; line++) {
      const slice = text.slice(line * maxChars, (line + 1) * maxChars);
      if (slice) ctx.fillText(slice, 82, 668 + line * 36);
    }

    ctx.fillStyle = '#171D1C';
    ctx.fillRect(48, 814, W - 96, 176);

    ctx.fillStyle = '#F6F2E9';
    ctx.fillRect(72, 838, 128, 128);
    ctx.fillStyle = '#144A3E';
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if ((r + c * 3 + payload.score) % 2 === 0 || (r < 2 && c < 2) || (r > 4 && c < 2) || (r < 2 && c > 4)) {
          ctx.fillRect(84 + c * 15, 850 + r * 15, 11, 11);
        }
      }
    }

    ctx.fillStyle = '#F6F2E9';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('远路播客精选原声 × Bilibili Toy', 226, 884);
    ctx.fillStyle = '#B8D4CC';
    ctx.font = '22px sans-serif';
    ctx.fillText('B站搜索 UP主「远路漫漫」或「远路播客」', 226, 926);
    ctx.fillStyle = '#E8A441';
    ctx.font = '20px monospace';
    ctx.fillText('开启您的专属声音旅程 · 零安装免下载', 226, 962);
  }, [payload]);

  if (!payload) return null;

  const handleSave = async () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const msg = await toyBridge.savePosterImage(
      dataUrl,
      `yuanlu-express-${payload.stationCode.toLowerCase()}.png`
    );
    setStatusMsg(msg);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="漫游战绩卡预览"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--yl-border)] bg-[var(--yl-brand-surface)] overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--yl-border)]">
          <h3 className="text-base font-semibold text-[var(--yl-ink)]">
            {payload.kind === 'checkup' ? '《远路·环球听力登机牌》' : '《远路·声途漫游战绩卡》'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭战绩卡弹窗"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--yl-ink-muted)] hover:text-[var(--yl-ink)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center gap-4 max-h-[76vh] overflow-y-auto">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[320px] h-auto rounded-xl border border-[var(--yl-border)] shadow-sm"
          />

          {statusMsg && (
            <div className="w-full flex items-center gap-2 rounded-lg bg-[var(--yl-brand-primary)]/10 px-3 py-2 text-xs text-[var(--yl-brand-primary)] font-medium">
              <Check className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="w-full flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--yl-brand-primary)] hover:bg-[var(--yl-brand-primary-hover)] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>保存战绩卡 PNG</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--yl-border)] text-sm font-medium text-[var(--yl-ink)] hover:bg-[var(--yl-canvas)] transition-colors cursor-pointer"
            >
              返回
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
