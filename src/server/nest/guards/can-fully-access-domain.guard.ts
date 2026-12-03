import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { getConfig } from "../../infra/config/index.js";
import { assertCanFullyAccessDomain } from "../../modules/access/access.js";
import { VisitorContext } from "../context/visitor.context.js";

/**
 * body/query/params 上的 domainId（空则默认域）→ assertCanFullyAccessDomain。
 * 用于创建文档/目录等需域协作身份的写入口。
 */
@Injectable()
export class CanFullyAccessDomainGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    const body = (req.body ?? {}) as { domainId?: unknown };
    const raw = String(
      body.domainId ?? req.params.domainId ?? req.query.domainId ?? "",
    ).trim();
    const domainId = raw || getConfig().defaultDomainId;
    assertCanFullyAccessDomain(VisitorContext.visitorId(), domainId);
    return true;
  }
}
