import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import {
  OptionalVisitorId,
  VisitorId,
} from "../../../nest/decorators/visitor.decorators.js";
import { RequireVisitorGuard } from "../../../nest/guards/require-visitor.guard.js";
import { DocumentError } from "../../access/access-control.js";
import { findDomainByName } from "../../domains/repo/domain.repo.js";
import { treeIncludeTypes } from "../../../../shared/file-type-policy.js";
import {
  createDocument,
  getDocument,
  getDocumentCommit,
  getDocumentMergeContext,
  getDocumentSyncStatus,
  listDeletedDocuments,
  listDocumentCommits,
  listDocuments,
  listFolderChildren,
  moveDocument,
  removeDocument,
  removeFolder,
  restoreDocumentFromAudit,
  restoreDocumentVersion,
  updateDocument,
} from "../application/document.application.js";
import { convertDocumentContent } from "../utils/convert-content.js";
import { suggestCommitMessage } from "../suggest-commit-message.js";
import { suggestDocumentMerge } from "../ai-merge.service.js";
import { suggestMergeMessage } from "../suggest-merge-message.js";
import { suggestMergeResolutions } from "../suggest-merge-resolutions.js";
import { buildFolderSubtree } from "../../tree/tree.application.js";
import { searchDocuments, tokenizeQuery } from "../../search/search.service.js";
import {
  listEmbeddingIndex,
  rebuildEmbeddingIndex,
} from "../../search/embedding-admin.js";
import { isEmbeddingReady } from "../../search/embedding-model.js";
import { ConvertDocumentRequest } from "../request/convert-document.request.js";
import { CreateDocumentRequest } from "../request/create-document.request.js";
import { EmbeddingIndexRequest } from "../request/embedding-index.request.js";
import { EmbeddingRebuildRequest } from "../request/embedding-rebuild.request.js";
import { GetDocumentRequest } from "../request/get-document.request.js";
import { ListDeletedDocumentsRequest } from "../request/list-deleted-documents.request.js";
import { ListDocumentsRequest } from "../request/list-documents.request.js";
import { MergeContextRequest } from "../request/merge-context.request.js";
import { MoveDocumentRequest } from "../request/move-document.request.js";
import { RestoreDocumentRequest } from "../request/restore-document.request.js";
import { SearchDocumentsRequest } from "../request/search-documents.request.js";
import { SuggestCommitMessageRequest } from "../request/suggest-commit-message.request.js";
import { SuggestDocumentMergeRequest } from "../request/suggest-document-merge.request.js";
import { SuggestMergeMessageRequest } from "../request/suggest-merge-message.request.js";
import { SuggestMergeResolutionsRequest } from "../request/suggest-merge-resolutions.request.js";
import { SyncStatusRequest } from "../request/sync-status.request.js";
import { UpdateDocumentRequest } from "../request/update-document.request.js";

@Controller("api/documents")
export class DocumentsController {
  @Get("deleted")
  @UseGuards(RequireVisitorGuard)
  listDeleted(
    @VisitorId() visitorId: string,
    @Query() query: ListDeletedDocumentsRequest,
  ) {
    return listDeletedDocuments({
      actorVisitorId: visitorId,
      limit: query.limit ?? 50,
    });
  }

  @Post("restore")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RequireVisitorGuard)
  restore(
    @VisitorId() visitorId: string,
    @Body() body: RestoreDocumentRequest,
  ) {
    return restoreDocumentFromAudit({
      actorVisitorId: visitorId,
      auditId: body.auditId,
    });
  }

  @Get()
  list(
    @OptionalVisitorId() visitorId: string | null,
    @Query() query: ListDocumentsRequest,
  ) {
    let domainId = query.domainId;
    if (query.domainName) {
      const domain = findDomainByName(query.domainName);
      if (!domain) {
        throw new DocumentError(
          "DOMAIN_NOT_FOUND",
          `domain '${query.domainName}' not found`,
          404,
        );
      }
      domainId = domain.domain_id;
    }
    return listDocuments(domainId, visitorId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(RequireVisitorGuard)
  create(
    @VisitorId() visitorId: string,
    @Body() body: CreateDocumentRequest,
  ) {
    return createDocument({
      actorVisitorId: visitorId,
      fileName: body.fileName,
      content: body.content,
      displayName: body.displayName,
      domainId: body.domainId,
      permission: body.permission,
      parentId: body.parentId,
      contentFormat: body.contentFormat === "markdown" ? "markdown" : undefined,
      fileType: body.fileType,
    });
  }

  @Post("convert")
  convert(@Body() body: ConvertDocumentRequest) {
    return { content: convertDocumentContent(body) };
  }

  @Get("embedding-index")
  embeddingIndex(
    @OptionalVisitorId() visitorId: string | null,
    @Query() query: EmbeddingIndexRequest,
  ) {
    return listEmbeddingIndex({ visitorId, domainId: query.domainId });
  }

  @Post("embedding-rebuild")
  embeddingRebuild(
    @OptionalVisitorId() visitorId: string | null,
    @Body() body: EmbeddingRebuildRequest,
  ) {
    return rebuildEmbeddingIndex({
      visitorId,
      documentIds: body.documentIds,
    });
  }

  @Post("search")
  async search(
    @OptionalVisitorId() visitorId: string | null,
    @Body() body: SearchDocumentsRequest,
  ) {
    const results = await searchDocuments({
      query: body.query,
      visitorId,
      domainId: body.domainId,
      topN: body.topN,
      mode: body.mode,
    });
    return {
      results,
      modelReady: isEmbeddingReady(),
      tokens: tokenizeQuery(body.query),
    };
  }

  @Get("folder/:folderId/children")
  folderChildren(
    @OptionalVisitorId() visitorId: string | null,
    @Param("folderId") folderId: string,
  ) {
    return listFolderChildren(folderId, visitorId);
  }

  @Get("folder/:folderId/tree")
  folderTree(
    @OptionalVisitorId() visitorId: string | null,
    @Param("folderId") folderId: string,
  ) {
    return buildFolderSubtree(folderId, visitorId, {
      includeTypes: treeIncludeTypes(),
    });
  }

  @Delete("folder/:folderDocumentId")
  @UseGuards(RequireVisitorGuard)
  deleteFolder(
    @VisitorId() visitorId: string,
    @Param("folderDocumentId") folderDocumentId: string,
  ) {
    return removeFolder({ actorVisitorId: visitorId, folderDocumentId });
  }

  @Get(":documentId/sync-status")
  syncStatus(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Query() query: SyncStatusRequest,
  ) {
    return getDocumentSyncStatus(
      documentId,
      query.localBaseCommitId,
      visitorId,
    );
  }

  @Get(":documentId/merge-context")
  mergeContext(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Query() query: MergeContextRequest,
  ) {
    return getDocumentMergeContext(
      documentId,
      query.localBaseCommitId,
      query.remoteCommitId,
      visitorId,
    );
  }

  @Get(":documentId/commits")
  listCommits(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
  ) {
    return listDocumentCommits(documentId, visitorId);
  }

  @Get(":documentId/commits/:commitId")
  getCommit(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Param("commitId") commitId: string,
  ) {
    return getDocumentCommit(documentId, commitId, visitorId);
  }

  @Post(":documentId/commits/:commitId/restore")
  @UseGuards(RequireVisitorGuard)
  restoreCommit(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Param("commitId") commitId: string,
  ) {
    return restoreDocumentVersion({
      actorVisitorId: visitorId,
      documentId,
      commitId,
    });
  }

  @Get(":documentId")
  get(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Query() query: GetDocumentRequest,
  ) {
    return getDocument(documentId, visitorId, query.format);
  }

  @Post(":documentId/move")
  @UseGuards(RequireVisitorGuard)
  move(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: MoveDocumentRequest,
  ) {
    return moveDocument({
      actorVisitorId: visitorId,
      documentId,
      parentId: body.parentId,
    });
  }

  @Put(":documentId")
  @UseGuards(RequireVisitorGuard)
  update(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: UpdateDocumentRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const doc = updateDocument({
      actorVisitorId: visitorId,
      documentId,
      content: body.content,
      displayName: body.displayName,
      permission: body.permission,
      contentFormat: body.contentFormat,
      version: body.version,
      message: body.message,
      source: body.source,
    });

    if (body.version?.merge) {
      res.status(HttpStatus.NO_CONTENT);
      return;
    }
    return doc;
  }

  @Post(":documentId/suggest-commit-message")
  @UseGuards(RequireVisitorGuard)
  suggestCommitMessage(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: SuggestCommitMessageRequest,
  ) {
    return suggestCommitMessage({
      actorVisitorId: visitorId,
      documentId,
      content: body.content,
      contentFormat: body.contentFormat,
    });
  }

  @Post(":documentId/suggest-document-merge")
  @UseGuards(RequireVisitorGuard)
  suggestDocumentMerge(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: SuggestDocumentMergeRequest,
  ) {
    return suggestDocumentMerge({
      actorVisitorId: visitorId,
      documentId,
      localContent: body.localContent,
      localBaseCommitId: body.localBaseCommitId,
      contentFormat: body.contentFormat,
    });
  }

  @Post(":documentId/suggest-merge-resolutions")
  @UseGuards(RequireVisitorGuard)
  suggestMergeResolutions(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: SuggestMergeResolutionsRequest,
  ) {
    const conflictMarkdown = body.conflictMarkdown ?? body.markedText;
    if (typeof conflictMarkdown !== "string") {
      throw new BadRequestException("conflictMarkdown is required");
    }
    return suggestMergeResolutions({
      actorVisitorId: visitorId,
      documentId,
      conflictMarkdown,
    });
  }

  @Post(":documentId/suggest-merge-message")
  @UseGuards(RequireVisitorGuard)
  suggestMergeMessage(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: SuggestMergeMessageRequest,
  ) {
    return suggestMergeMessage({
      actorVisitorId: visitorId,
      documentId,
      localContent: body.localContent,
      remoteContent: body.remoteContent,
      mergedContent: body.mergedContent,
      baseContent: body.baseContent,
      contentFormat: body.contentFormat,
    });
  }

  @Delete(":documentId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(RequireVisitorGuard)
  remove(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
  ): void {
    removeDocument({ actorVisitorId: visitorId, documentId });
  }
}
