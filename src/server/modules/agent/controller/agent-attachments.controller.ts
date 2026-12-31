import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { VisitorId } from "../../../nest/decorators/visitor.decorators.js";
import { RequireVisitorGuard } from "../../../nest/guards/require-visitor.guard.js";
import {
  createAgentAttachmentShareUrl,
  getAttachmentAccept,
  readAgentAttachment,
  readSharedAgentAttachment,
  saveAgentAttachment,
} from "../application/agent.application.js";
import { AgentAttachmentUploadInterceptor } from "../../../nest/interceptors/agent-attachment-upload.interceptor.js";
import {
  contentDispositionAttachment,
  sanitizeDownloadName,
} from "../../assets/asset-headers.js";

@Controller("api/agent")
@UseGuards(RequireVisitorGuard)
export class AgentAttachmentsController {
  @Get("attachments/accept")
  accept() {
    return getAttachmentAccept();
  }

  @Post("attachments")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(AgentAttachmentUploadInterceptor)
  upload(
    @VisitorId() visitorId: string,
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    const sessionId =
      typeof req.body?.sessionId === "string" ? req.body.sessionId : "";
    return saveAgentAttachment({ visitorId, sessionId, file });
  }

  @Get("attachments/:id/share-url")
  async shareUrl(@VisitorId() visitorId: string, @Param("id") id: string) {
    return createAgentAttachmentShareUrl(visitorId, id);
  }

  @Get("attachments/:id")
  async download(
    @VisitorId() visitorId: string,
    @Param("id") id: string,
    @Query("name") name: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { meta, data } = await readAgentAttachment(visitorId, id);
    const downloadName = name ? sanitizeDownloadName(name) ?? meta.name : null;
    if (downloadName) {
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Disposition", contentDispositionAttachment(downloadName));
    } else {
      res.setHeader("Content-Type", meta.mime || "application/octet-stream");
    }
    res.setHeader("Cache-Control", "private, max-age=300");
    return new StreamableFile(Buffer.from(data));
  }
}

@Controller("api/agent/attachments")
export class AgentAttachmentShareController {
  @Get("share/:id")
  async share(
    @Param("id") id: string,
    @Query("exp") exp: string | undefined,
    @Query("sig") sig: string | undefined,
    @Query("name") name: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { meta, data } = await readSharedAgentAttachment(id, exp, sig);
    const downloadName = name ? sanitizeDownloadName(name) ?? meta.name : null;
    if (downloadName) {
      res.setHeader("Content-Type", "application/octet-stream");
      res.setHeader("Content-Disposition", contentDispositionAttachment(downloadName));
    } else {
      res.setHeader("Content-Type", meta.mime || "application/octet-stream");
    }
    res.setHeader("Cache-Control", "private, max-age=300");
    return new StreamableFile(Buffer.from(data));
  }
}
