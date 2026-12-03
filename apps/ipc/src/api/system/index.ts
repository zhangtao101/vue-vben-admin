/**
 * [INPUT]: 依赖 sysUser.service.ts 中的系统用户 API 定义
 * [OUTPUT]: 对外统一导出 system 模块 API
 * [POS]: IPC API 的 system 模块入口，供顶层 api/index.ts 聚合
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 13:58:25
 */
export * from './sysUser.service';
