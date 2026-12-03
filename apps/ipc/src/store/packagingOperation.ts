import { ref } from 'vue';

import { defineStore } from 'pinia';

/** 本地持久化存储 key */
const STORAGE_KEY = 'ipc_packaging_operation_selection';

/** 包装作业需要保留的表单状态 */
export interface PackagingOperationSelection {
  /** 子产线编码（lineCode 下拉选中值） */
  lineCode?: string;
  /** 工单号（workSheetCode） */
  workSheetCode?: string;
}

/** 工作站编码 → 已保存的表单状态 */
type SelectionMap = Record<string, PackagingOperationSelection>;

/**
 * 从 localStorage 读取已保存的包装作业表单状态
 * @returns {SelectionMap} 已保存的状态映射，无数据或解析失败时返回空对象
 * @throws 不主动抛出异常
 * @since 2026-12-03 17:30:00
 */
function loadSelections(): SelectionMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as SelectionMap;
    }
  } catch {
    // 解析失败时忽略，返回空对象
  }
  return {};
}

export const usePackagingOperationStore = defineStore(
  'packagingOperation',
  () => {
    /** 工作站 → 表单状态（初始化时从本地存储恢复） */
    const selections = ref<SelectionMap>(loadSelections());

    /**
     * 持久化当前状态到 localStorage
     * @returns {void} 无返回值
     * @since 2026-12-03 17:30:00
     */
    function persist() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selections.value));
    }

    /**
     * 查询指定工作站已保存的表单状态
     * @param {string} stationKey - 工作站标识
     * @returns {PackagingOperationSelection | undefined} 已保存状态，未保存时返回 undefined
     * @since 2026-12-03 17:30:00
     */
    function getSelection(stationKey: string) {
      return selections.value[stationKey];
    }

    /**
     * 保存指定工作站的表单状态：两个值都为空时清除记录
     * @param {string} stationKey - 工作站标识
     * @param {PackagingOperationSelection} selection - 表单状态
     * @returns {void} 无返回值，写入后立即持久化
     * @since 2026-12-03 17:30:00
     */
    function setSelection(
      stationKey: string,
      selection: PackagingOperationSelection,
    ) {
      if (!selection.lineCode && !selection.workSheetCode) {
        clearSelection(stationKey);
        return;
      }
      selections.value = {
        ...selections.value,
        [stationKey]: { ...selection },
      };
      persist();
    }

    /**
     * 清除指定工作站的已保存状态（不使用动态 delete）
     * @param {string} stationKey - 工作站标识
     * @returns {void} 无返回值
     * @since 2026-12-03 17:30:00
     */
    function clearSelection(stationKey: string) {
      if (!selections.value[stationKey]) {
        return;
      }
      const map: SelectionMap = {};
      Object.keys(selections.value).forEach((key) => {
        const value = selections.value[key];
        if (key !== stationKey && value) {
          map[key] = value;
        }
      });
      selections.value = map;
      persist();
    }

    /**
     * 重置为初始状态（供 resetAllStores 统一调用）
     * @returns {void} 无返回值
     * @since 2026-12-03 17:30:00
     */
    function $reset() {
      selections.value = {};
      localStorage.removeItem(STORAGE_KEY);
    }

    return {
      selections,
      getSelection,
      setSelection,
      clearSelection,
      $reset,
    };
  },
);
