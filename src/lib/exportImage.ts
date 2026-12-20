import { toBlob } from 'html-to-image';

export const SHARE_WIDTH = 720;

/** 렌더 직후 한 프레임 기다린 뒤 캡처 (폰트·레이아웃 안정화) */
export const nextPaint = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** 카드 DOM을 720px 폭 PNG Blob으로 변환 */
export async function renderToPngBlob(node: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  const blob = await toBlob(node, { pixelRatio: 1, backgroundColor: '#ffffff', cacheBust: true });
  if (!blob) throw new Error('이미지를 만들지 못했어요');
  return blob;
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
