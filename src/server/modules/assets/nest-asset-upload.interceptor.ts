import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import type { Request, Response } from "express";
import crypto from "node:crypto";
import multer from "multer";
import path from "node:path";
import { Observable } from "rxjs";
import { getConfig } from "../../infra/config";
import { getMaxUploadBytes } from "../../infra/config/server-settings.js";
import { visitorFromRequest, VisitorContext } from "../../nest/context/visitor.context.js";
import { assetUploadError } from "./asset-upload-envelope.js";
import { isAllowedAssetUpload } from "./asset-headers.js";

/**
 * 每次请求按当前上传上限建 multer（对齐旧 Express 路由）。
 * 字段名 `file[]`（与前端 FormData 一致）。
 */
@Injectable()
export class NestAssetUploadInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const visitor = visitorFromRequest(req);
    const cfg = getConfig();
    const upload = multer({
      storage: multer.diskStorage({
        destination: (_req, _file, cb) => {
          cb(null, cfg.assetsDir);
        },
        filename: (_req, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase() || ".bin";
          cb(null, `${crypto.randomUUID()}${ext}`);
        },
      }),
      limits: { fileSize: getMaxUploadBytes(), files: 24 },
      fileFilter: (_req, file, cb) => {
        if (!isAllowedAssetUpload(file.originalname, file.mimetype)) {
          cb(new Error("unsupported file type"));
          return;
        }
        cb(null, true);
      },
    });

    return new Observable((subscriber) => {
      upload.array("file[]", 20)(req, res, (err: unknown) => {
        if (err) {
          subscriber.error(
            new HttpException(
              assetUploadError(err instanceof Error ? err.message : "upload failed"),
              400,
            ),
          );
          return;
        }
        // multer 的完成回调发生在请求流事件里，可能已失去中间件创建的 ALS 上下文；
        // 进入 controller 前恢复访客上下文，避免 @VisitorId() 报 no visitor。
        VisitorContext.run(visitor, () => {
          next.handle().subscribe(subscriber);
        });
      });
    });
  }
}
