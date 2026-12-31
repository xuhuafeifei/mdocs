import { AsyncLocalStorage } from "node:async_hooks";
import type { Visitors } from "../../modules/visitor/entity/visitor.entity.js";

type Store = {
  visitor: Visitors | null;
};

const als = new AsyncLocalStorage<Store>();

type VisitorRequest = {
  visitor?: Visitors | null;
};

/** 把当前访客挂到 request 上，供异步拦截器回调里恢复 ALS 上下文。 */
export function attachVisitorToRequest(req: object, visitor: Visitors | null): void {
  (req as VisitorRequest).visitor = visitor;
}

/** 从 request 读取已解析访客（不依赖 ALS）。 */
export function visitorFromRequest(req: object): Visitors | null {
  return (req as VisitorRequest).visitor ?? null;
}

/**
 * 请求级访客上下文（ALS）。
 * 由 VisitorAuthMiddleware 写入；decorators / guards 读取。
 * modules/application 禁止 import（业务显式传 visitorId）。
 */
export const VisitorContext = {
  run<T>(visitor: Visitors | null, fn: () => T): T {
    return als.run({ visitor }, fn);
  },

  visitor(): Visitors | null {
    return als.getStore()?.visitor ?? null;
  },

  visitorId(): string | null {
    return als.getStore()?.visitor?.visitor_id ?? null;
  },

  /** 要求已登录；未登录抛错由调用方 Guard/装饰器处理前不应调用 */
  requireVisitor(): Visitors {
    const v = VisitorContext.visitor();
    if (!v) {
      throw new Error("VisitorContext: no visitor in scope");
    }
    return v;
  },

  requireVisitorId(): string {
    return VisitorContext.requireVisitor().visitor_id;
  },
};
