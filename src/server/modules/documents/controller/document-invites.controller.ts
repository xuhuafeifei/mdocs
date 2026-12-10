import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { VisitorId } from "../../../nest/decorators/visitor.decorators.js";
import { RequireVisitorGuard } from "../../../nest/guards/require-visitor.guard.js";
import {
  addDocumentInvite,
  getDocumentInvites,
  removeDocumentInvite,
} from "../application/document.application.js";
import { AddDocumentInviteRequest } from "../request/add-document-invite.request.js";

@Controller("api/documents")
@UseGuards(RequireVisitorGuard)
export class DocumentInvitesController {
  @Get(":documentId/invites")
  list(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
  ) {
    return getDocumentInvites(documentId, visitorId);
  }

  @Post(":documentId/invites")
  @HttpCode(HttpStatus.NO_CONTENT)
  add(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: AddDocumentInviteRequest,
  ): void {
    addDocumentInvite(
      visitorId,
      documentId,
      body.targetVisitorId,
      body.targetPermission,
    );
  }

  @Delete(":documentId/invites/:targetVisitorId")
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Param("targetVisitorId") targetVisitorId: string,
  ): void {
    removeDocumentInvite(visitorId, documentId, targetVisitorId);
  }
}
