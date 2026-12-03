/**
 * [INPUT]: 依赖 ai、andon、author、baseInfo、core、flow 等业务 API 模块
 * [OUTPUT]: 对外统一导出 IPC 应用全部 API 函数与类型
 * [POS]: IPC API 顶层入口，供页面与组件通过 #/api 引用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 13:58:25
 */
export * from './ai';
export * from './andon';
export * from './author';
export * from './baseInfo';
export * from './core';
export * from './flow';
export * from './poorHandling';
export * from './sheet';
export * from './system';
export * from './utils';
