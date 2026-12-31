import { toBlob } from 'html-to-image';

export const SHARE_WIDTH = 720;

/** 렌더 직후 한 프레임 기다린 뒤 캡처 (폰트·레이아웃 안정화) */
export const nextPaint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** 금액 모양의 숫자만 찾는다: 1,000 이상 콤마 숫자, 5자리 이상 숫자. 연도(…년), 퍼센트(…%), 소수는 제외 */
const AMOUNT = /(?<![\d.])(\d{1,3}(?:,\d{3})+|\d{5,})(?![\d.]|년|%)/g;

/** 저장할 때 한 번 물어본다. 확인 = 금액 가리기, 취소 = 그대로 저장 (둘 다 저장은 된다) */
export function askMaskAmounts(): boolean {
  return window.confirm('금액을 가리고 저장할까요?\n확인: 금액을 ●●●●로 가려서 저장\n취소: 금액 그대로 저장');
}

/** 카드 안의 금액 글자를 가린다. 되돌리는 함수를 돌려준다 (화면 기록은 건드리지 않음) */
export function maskAmountsIn(node: HTMLElement): () => void {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const changed: [Text, string][] = [];
  let n = walker.nextNode();
  while (n) {
    const t = n as Text;
    const before = t.textContent ?? '';
    const after = before.replace(AMOUNT, '●●●●');
    if (after !== before) {
      changed.push([t, before]);
      t.textContent = after;
    }
    n = walker.nextNode();
  }
  return () => changed.forEach(([t, s]) => (t.textContent = s));
}

/** 카드 DOM을 720px 폭 PNG Blob으로 변환 (mask가 true면 금액을 가린다) */
export async function renderToPngBlob(node: HTMLElement, opts: { mask?: boolean } = {}): Promise<Blob> {
  await document.fonts.ready;
  const restore = opts.mask ? maskAmountsIn(node) : () => {};
  try {
    const blob = await toBlob(node, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true });
    if (!blob) throw new Error('이미지를 만들지 못했어요');
    return blob;
  } finally {
    restore();
  }
}

/** 모바일은 공유 시트를 먼저 시도하고, 그 외에는 파일로 저장 */
export async function saveOrShare(blob: Blob, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (window.matchMedia('(pointer: coarse)').matches && nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // 그 밖의 실패는 아래 다운로드로 대체
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
