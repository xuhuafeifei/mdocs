import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Observable } from "rxjs";
import { createAgentAttachmentUpload } from "../../modules/agent/core/attachments/upload.js";
import { AgentError } from "../../modules/agent/agent-error.js";
import { visitorFromRequest, VisitorContext } from "../context/visitor.context.js";

/** Agent 聊天附件单文件上传（字段名 `file`）。 */
@Injectable()
export class AgentAttachmentUploadInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const visitor = visitorFromRequest(req);
    const upload = createAgentAttachmentUpload();

    return new Observable((subscriber) => {
      upload.single("file")(req, res, (err: unknown) => {
        if (err) {
          subscriber.error(
            new AgentError(
              "BAD_REQUEST",
              err instanceof Error ? err.message : String(err),
              400,
            ),
          );
          return;
        }
        // 同 NestAssetUploadInterceptor：异步上传回调里恢复访客 ALS 上下文。
        VisitorContext.run(visitor, () => {
          next.handle().subscribe(subscriber);
        });
      });
    });
  }
}
