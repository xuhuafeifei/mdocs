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
import { DocumentError } from "../../access/access-control.js";
import {
  getJobFile,
  saveJobConfig,
  saveMonitorConfig,
} from "../../jobs/job-config.service.js";
import {
  cancelJobRunForDocument,
  deleteJobData,
  getJobData,
  getJobRuns,
  manualRunJob,
} from "../../jobs/job-run.service.js";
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
    return getJobFile(documentId, visitorId);
  }

  @Put(":documentId/job-config")
  @UseGuards(RequireVisitorGuard)
  async putConfig(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: JobConfigPutRequest,
  ) {
    const JobConfig = await saveJobConfig({
      actorVisitorId: visitorId,
      documentId,
      cron: body.cron,
      prompt: body.prompt,
      jobType: body.jobType,
      tableSchema: body.tableSchema,
    });
    return { JobConfig };
  }

  @Put(":documentId/monitor-config")
  @UseGuards(RequireVisitorGuard)
  async putMonitor(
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
    const MonitorConfig = await saveMonitorConfig({
      actorVisitorId: visitorId,
      documentId,
      rules,
    });
    return { MonitorConfig };
  }

  @Get(":documentId/job-runs")
  listRuns(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Query() query: JobLimitRequest,
  ) {
    return { runs: getJobRuns(documentId, query.limit, visitorId) };
  }

  @Get(":documentId/job-data")
  listData(
    @OptionalVisitorId() visitorId: string | null,
    @Param("documentId") documentId: string,
    @Query() query: JobLimitRequest,
  ) {
    return { points: getJobData(documentId, query.limit, visitorId) };
  }

  @Delete(":documentId/job-data")
  @UseGuards(RequireVisitorGuard)
  deleteData(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Body() body: JobDataDeleteRequest,
  ) {
    return deleteJobData({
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
    return manualRunJob(documentId, visitorId);
  }

  @Post(":documentId/job-runs/:runId/cancel")
  @UseGuards(RequireVisitorGuard)
  cancel(
    @VisitorId() visitorId: string,
    @Param("documentId") documentId: string,
    @Param("runId") runIdRaw: string,
  ) {
    const runId = Number(runIdRaw);
    if (!Number.isFinite(runId)) {
      throw new DocumentError("BAD_REQUEST", "invalid runId", 400);
    }
    return cancelJobRunForDocument({
      actorVisitorId: visitorId,
      documentId,
      jobRunningId: runId,
    });
  }
}
