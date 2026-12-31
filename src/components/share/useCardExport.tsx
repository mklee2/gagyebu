import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { collectMaskGroups, nextPaint, renderToPngBlob, saveOrShare } from '@/lib/exportImage';

type Phase = 'idle' | 'pick' | 'render' | 'ask' | 'save';
export type Period = 'month' | 'year';

/**
 * 숨은 카드를 PNG로 저장한다. 저장 전에 (선택) 월/연 기준을 고르게 하고, 가릴 항목을 고르게 한다.
 * filename은 문자열이거나, 고른 기준에 따라 이름을 만드는 함수다.
 */
export function useCardExport(filename: string | ((p: Period) => string), pickPeriod = false) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [period, setPeriod] = useState<Period>('month');
  const [groups, setGroups] = useState<string[]>([]);
  const maskRef = useRef<Set<string> | null>(null);
  const name = typeof filename === 'function' ? filename(period) : filename;

  useEffect(() => {
    if (phase === 'render') {
      (async () => {
        await nextPaint();
        const found = collectMaskGroups(ref.current!);
        if (found.length === 0) {
          maskRef.current = null;
          setPhase('save');
        } else {
          setGroups(found);
          setPhase('ask');
        }
      })();
    }
    if (phase === 'save') {
      (async () => {
        try {
          await nextPaint();
          const blob = await renderToPngBlob(ref.current!, { mask: maskRef.current ?? undefined });
          const r = await saveOrShare(blob, name);
          if (r === 'downloaded') toast.success('이미지를 저장했어요');
          if (r === 'shared') toast.success('공유 창을 열었어요');
        } catch (e) {
          console.error(e);
          toast.error('이미지를 만들지 못했어요');
        } finally {
          maskRef.current = null;
          setPhase('idle');
        }
      })();
    }
  }, [phase, name]);

  const dialog =
    phase === 'pick' ? (
      <PeriodPicker onPick={(p) => { setPeriod(p); setPhase('render'); }} onCancel={() => setPhase('idle')} />
    ) : phase === 'ask' ? (
      <MaskDialog
        groups={groups}
        onConfirm={(picked) => {
          maskRef.current = picked;
          setPhase('save');
        }}
        onCancel={() => setPhase('idle')}
      />
    ) : null;

  return {
    ref,
    exporting: phase === 'render' || phase === 'ask' || phase === 'save',
    period,
    start: () => setPhase(pickPeriod ? 'pick' : 'render'),
    dialog,
  };
}

/** 로드맵 이미지를 월 기준(2027년 1월)으로 만들지, 연 기준(2027년)으로 만들지 고른다 */
export function PeriodPicker({ onPick, onCancel }: { onPick(p: Period): void; onCancel(): void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="이미지 기준 고르기" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-4 shadow-xl">
        <p className="mb-1 font-bold">이미지 제목을 어떤 기준으로 할까요?</p>
        <p className="mb-4 text-xs text-muted-foreground">월 기준은 「2027년 1월 단기 로드맵」, 연 기준은 「2027년 단기 로드맵」처럼 나와요.</p>
        <div className="flex flex-col gap-2">
          <Button onClick={() => onPick('month')}>월 기준</Button>
          <Button variant="outline" onClick={() => onPick('year')}>연 기준</Button>
          <Button variant="ghost" onClick={onCancel}>취소</Button>
        </div>
      </div>
    </div>
  );
}

/** 가릴 항목을 체크하는 창 */
export function MaskDialog({
  groups,
  onConfirm,
  onCancel,
}: {
  groups: string[];
  onConfirm(picked: Set<string> | null): void;
  onCancel(): void;
}) {
  const [picked, setPicked] = useState<Set<string>>(() => new Set(groups));
  const toggle = (g: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  return (
    <div role="dialog" aria-modal="true" aria-label="가릴 항목 고르기" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-4 shadow-xl">
        <p className="mb-1 font-bold">가릴 항목을 고르세요</p>
        <p className="mb-3 text-xs text-muted-foreground">체크한 항목의 금액만 ●●●●로 가려서 저장해요. 앱 안의 기록은 그대로예요.</p>
        <div className="mb-2 flex gap-3 text-xs">
          <button type="button" className="underline" onClick={() => setPicked(new Set(groups))}>전체 선택</button>
          <button type="button" className="underline" onClick={() => setPicked(new Set())}>전체 해제</button>
        </div>
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {groups.map((g) => (
            <li key={g}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.has(g)} onChange={() => toggle(g)} />
                {g}
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>취소</Button>
          <Button size="sm" variant="outline" onClick={() => onConfirm(null)}>가리지 않고 저장</Button>
          <Button size="sm" onClick={() => onConfirm(picked)}>선택 항목 가리고 저장</Button>
        </div>
      </div>
    </div>
  );
}

/** 월말 이미지를 정산과 예산 중 무엇으로 만들지 고른다 */
export function ModePicker({ onPick, onCancel }: { onPick(m: 'settle' | 'budget'): void; onCancel(): void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="이미지 종류 고르기" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-card p-4 shadow-xl">
        <p className="mb-1 font-bold">어떤 이미지로 만들까요?</p>
        <p className="mb-4 text-xs text-muted-foreground">정산은 예산과 실제 지출을 함께 보여 줘요. 예산은 예산 금액과 예산 피드백만 보여 줘요.</p>
        <div className="flex flex-col gap-2">
          <Button onClick={() => onPick('settle')}>정산 이미지</Button>
          <Button variant="outline" onClick={() => onPick('budget')}>예산 이미지</Button>
          <Button variant="ghost" onClick={onCancel}>취소</Button>
        </div>
      </div>
    </div>
  );
}
