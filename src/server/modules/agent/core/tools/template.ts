/**
 * 按主题写死注册单个 tool（不按 mode 组合；组合见 tools-registry）。
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { ToolDeps } from "./deps";
import {
  mdocsManualContentTool,
  mdocsManualOutlineTool,
} from "./tools";
import { listVisitorsTool } from "./visitors";
import {
  addDomainMembersTool,
  createDomainTool,
  listDomainMembersTool,
  listDomainsTool,
  setDomainPermissionTool,
} from "./domains";
import {
  createDocumentTool,
  createFolderTool,
  getDocumentCommitTool,
  getDocumentTool,
  inviteDocumentUserTool,
  listDocumentCommitsTool,
  listSemanticIndexTool,
  queryMyDocumentsTool,
  listTreeTool,
  moveDocumentTool,
  rebuildSemanticIndexTool,
  renameDocumentTool,
  searchDocumentsTool,
} from "./documents";
import { askUserChoiceTool } from "./choice";
import { overwriteDocumentTool } from "./overwrite";
import { documentEditTools } from "./document-edit";
import { documentMergeTools } from "./merge";
import { editorDraftTools } from "./editor-draft";
import { sheetTools } from "./sheet";
import { lexicalLinesTools } from "./lexical-lines";
import { pluginCliTools } from "./plugin-cli";
import { userSkillTools } from "./user-skills";
import { getNowTool } from "./time";
import { setThinkingLevelTool } from "./thinking";
import { hideAgentEntryTool } from "./hide-entry";
import { readAttachmentTool } from "../attachments/tools-read-attachment";
import { deepseekWebTools } from "./web";
import { pipelineTools } from "./pipeline";

/** 手册（skills 缺省时为空） */
export function manualTools(deps: ToolDeps): AgentTool[] {
  if (!deps.skills) return [];
  return [mdocsManualOutlineTool(deps), mdocsManualContentTool(deps)];
}

/** 与账号无关的轻量工具 */
export function utilityTools(deps: ToolDeps): AgentTool[] {
  return [
    getNowTool(),
    setThinkingLevelTool(deps),
    hideAgentEntryTool(deps),
    readAttachmentTool(deps),
    ...deepseekWebTools(deps),
  ];
}

/** 账号结构：访客 / 域 / 文档 */
export function accountTools(deps: ToolDeps): AgentTool[] {
  return [
    listVisitorsTool(deps),
    listDomainsTool(deps),
    createDomainTool(deps),
    listDomainMembersTool(deps),
    addDomainMembersTool(deps),
    setDomainPermissionTool(deps),
    searchDocumentsTool(deps),
    listTreeTool(deps),
    queryMyDocumentsTool(deps),
    listSemanticIndexTool(deps),
    rebuildSemanticIndexTool(deps),
    inviteDocumentUserTool(deps),
    getDocumentTool(deps),
    listDocumentCommitsTool(deps),
    getDocumentCommitTool(deps),
    createDocumentTool(deps),
    createFolderTool(deps),
    moveDocumentTool(deps),
    renameDocumentTool(deps),
    ...sheetTools(deps),
  ];
}

export function choiceTools(deps: ToolDeps): AgentTool[] {
  return [askUserChoiceTool(deps)];
}

export function overwriteTools(deps: ToolDeps): AgentTool[] {
  return [
    overwriteDocumentTool(deps),
    ...documentEditTools(deps),
    ...editorDraftTools(deps),
    ...documentMergeTools(deps),
    ...lexicalLinesTools(deps),
  ];
}

/** 私人用户 skill CRUD（list/create/update/delete；create/update 出表单卡） */
export function userSkillManageTools(deps: ToolDeps): AgentTool[] {
  return userSkillTools(deps);
}

/** 插件 CLI 自测 + query_skill（相对路径，系统拼前缀） */
export function pluginCliManageTools(deps: ToolDeps): AgentTool[] {
  return pluginCliTools(deps);
}

/** 插件流水线编排：临时工作区探测 + submit + CLI 自测 */
export function pluginPipelineTools(deps: ToolDeps): AgentTool[] {
  return [...pipelineTools(deps), ...pluginCliTools(deps)];
}
