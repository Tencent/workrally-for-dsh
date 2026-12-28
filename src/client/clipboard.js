// 部分嵌入式浏览器不提供 Clipboard API，另一些会拒绝写入。
export const copyText = async (text, onDone) => {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.readOnly = true;
    area.style.cssText = 'position:fixed;left:-9999px';
    document.body.appendChild(area);
    try {
      area.select();
      if (!document.execCommand('copy')) return false;
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }
  onDone?.();
  return true;
};
