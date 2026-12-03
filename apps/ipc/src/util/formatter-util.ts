/**
 * [INPUT]: 无外部依赖，使用 Intl.NumberFormat('en-US') 实现数值格式化。
 * [OUTPUT]: 对外提供 formatThousands 千分位格式化方法。
 * [POS]: 属于 IPC 通用工具类，供页面与组件格式化数量、金额等数值展示。
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-01 00:00:00
 */

const thousandsFormatter = new Intl.NumberFormat('en-US');

/**
 * 将数字或数字字符串格式化为千分位展示文本。
 * @param value 待格式化的数值或数字字符串
 * @returns 千分位格式化后的字符串；空值返回空串；无效值原样返回
 * @throws 不主动抛出异常
 * @since 2026-12-01
 */
export function formatThousands(value: null | number | string | undefined) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? thousandsFormatter.format(numericValue)
    : String(value);
}
