import { ref } from 'vue';

import { defineStore } from 'pinia';

/** 本地持久化存储 key */
const STORAGE_KEY = 'ipc_production_performance_query';

/** 工作站编码 → 查询条件与左侧选中子工单 */
type QueryMap = Record<string, { workSheetCode?: string; lotCode?: string }>;

/**
 * 从 localStorage 读取已保存的查询条件
 * @returns {QueryMap} 已保存的查询条件映射，无数据或解析失败时返回空对象
 * @throws 不主动抛出异常
 * @since 2026-11-18 00:00:00
 */
function loadQueries(): QueryMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as QueryMap;
    }
  } catch {
    // 解析失败时忽略，返回空对象
  }
  return {};
}

export const useProductionPerformanceStore = defineStore(
  'productionPerformance',
  () => {
    /** 工作站 → 查询条件（初始化时从本地存储恢复） */
    const queries = ref<QueryMap>(loadQueries());

    /**
     * 持久化当前查询条件到 localStorage
     * @returns {void} 无返回值
     * @since 2026-11-18 00:00:00
     */
    function persist() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(queries.value));
    }

    /**
     * 查询指定工作站已保存的搜索条件
     * @param {string} stationKey - 工作站标识（工作站编码，缺失时回退工序编码）
     * @returns {{ workSheetCode?: string } | undefined} 已保存的搜索条件，未保存时返回 undefined
     * @since 2026-11-18 00:00:00
     */
    function getQuery(stationKey: string) {
      return queries.value[stationKey];
    }

    /**
     * 保存指定工作站的搜索条件
     * @param {string} stationKey - 工作站标识
     * @param {object} query - 搜索条件
     * @param {string} query.workSheetCode - 工单号
     * @returns {void} 无返回值，写入后立即持久化
     * @since 2026-11-18 00:00:00
     */
    function setQuery(stationKey: string, query: { workSheetCode?: string }) {
      queries.value = {
        ...queries.value,
        [stationKey]: { ...queries.value[stationKey], ...query },
      };
      persist();
    }

    /**
     * 保存指定工作站左栏选中的子工单（用于关闭页面后再次打开时恢复）
     * @param {string} stationKey - 工作站标识
     * @param {string | undefined} lotCode - 子工单 lotCode，清空时传 undefined
     * @returns {void} 无返回值，写入后立即持久化
     * @since 2026-11-23 00:00:00
     */
    function setSelection(stationKey: string, lotCode?: string) {
      queries.value = {
        ...queries.value,
        [stationKey]: { ...queries.value[stationKey], lotCode },
      };
      persist();
    }

    /**
     * 查询指定工作站左栏已保存的选中子工单
     * @param {string} stationKey - 工作站标识
     * @returns {string | undefined} 已保存的 lotCode，未保存时返回 undefined
     * @since 2026-11-23 00:00:00
     */
    function getSelection(stationKey: string) {
      return queries.value[stationKey]?.lotCode;
    }

    /**
     * 重置为初始状态（供 resetAllStores 统一调用）
     * @returns {void} 无返回值
     * @since 2026-11-18 00:00:00
     */
    function $reset() {
      queries.value = {};
      localStorage.removeItem(STORAGE_KEY);
    }

    return {
      queries,
      getQuery,
      setQuery,
      setSelection,
      getSelection,
      $reset,
    };
  },
);
