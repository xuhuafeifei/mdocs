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
  UseGuards,
} from "@nestjs/common";
import {
  OptionalVisitorId,
  VisitorId,
} from "../../../nest/decorators/visitor.decorators.js";
import { RequireVisitorGuard } from "../../../nest/guards/require-visitor.guard.js";
import * as docs from "../application/documents.application.js";
import { JobConfigPutRequest } from "../request/job-config.put.request.js";
import { JobDataDeleteRequest } from "../request/job-data-delete.request.js";
import { JobLimitRequest } from "../request/job-limit.request.js";
import { MonitorConfigPutRequest } from "../request/monitor-config.put.request.js";

@Controller("api/documents")
export class DocumentJobsController {
  @Get(":documentId/job-config")
  getConfig(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
  ) {
    return docs.jobConfigGet(documentId, visitorId);
  }

  @Put(":documentId/job-config")
  @UseGuards(RequireVisitorGuard)
  putConfig(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: JobConfigPutRequest,
  ) {
    return docs.jobConfigPut({
      actorVisitorId: visitorId,
      documentId,
      cron: body.cron,
      prompt: body.prompt,
      jobType: body.jobType,
      tableSchema: body.tableSchema,
    });
  }

  @Put(":documentId/monitor-config")
  @UseGuards(RequireVisitorGuard)
  putMonitor(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: MonitorConfigPutRequest,
  ) {
    let rules: Array<{ monitorId?: string; rule?: string; threshold?: number }>;
    try {
      rules = body.resolveRules();
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : "rules required",
      );
    }
    return docs.monitorConfigPut({
      actorVisitorId: visitorId,
      documentId,
      rules,
    });
  }

  @Get(":documentId/job-runs")
  listRuns(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Query() query: JobLimitRequest,
  ) {
    return docs.jobRunsGet(documentId, visitorId, query.limit);
  }

  @Get(":documentId/job-data")
  listData(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Query() query: JobLimitRequest,
  ) {
    return docs.jobDataGet(documentId, visitorId, query.limit);
  }

  @Delete(":documentId/job-data")
  @UseGuards(RequireVisitorGuard)
  deleteData(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: JobDataDeleteRequest,
  ) {
    return docs.jobDataRemove({
      actorVisitorId: visitorId,
      documentId,
      ids: body.ids,
      all: body.all === true,
    });
  }

  @Post(":documentId/job-run")
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(RequireVisitorGuard)
  run(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
  ) {
    return docs.jobRunManual(documentId, visitorId);
  }

  @Post(":documentId/job-runs/:runId/cancel")
  @UseGuards(RequireVisitorGuard)
  cancel(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Param("runId") runId: string,
  ) {
    return docs.jobRunCancel(documentId, runId, visitorId);
  }
}
