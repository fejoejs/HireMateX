import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { Model, Connection } from 'mongoose';
import { ExternalBoardJob } from '../schemas/externaljob';
import { PendingConfirmation } from '../schemas/confirmation';
import { PendingDigest } from '../schemas/digest';
import { Job } from '../schemas/job';
import { Application } from '../schemas/application';
import { CrawlLog } from '../schemas/crawllog';
import { ApiLog } from '../schemas/apilog';
import { User } from '../schemas/user';
import { Resume } from '../schemas/resume';
import { JobMatch } from '../schemas/jobmatch';
import { SupportTicket } from '../schemas/ticket';
import { QueueService } from '../queue/queue.service';

@Injectable()
export class AdminDbService implements OnModuleInit {
  constructor(
    @InjectConnection() private connection: Connection,
    @InjectModel(ExternalBoardJob.name)
    private externalBoardJobModel: Model<ExternalBoardJob>,
    @InjectModel(PendingConfirmation.name)
    private pendingConfirmationModel: Model<PendingConfirmation>,
    @InjectModel(PendingDigest.name)
    private pendingDigestModel: Model<PendingDigest>,
    @InjectModel(Job.name) private jobModel: Model<Job>,
    @InjectModel(Application.name) private applicationModel: Model<Application>,
    @InjectModel(CrawlLog.name) private crawlLogModel: Model<CrawlLog>,
    @InjectModel(ApiLog.name) private apiLogModel: Model<ApiLog>,
    @InjectModel(User.name) private userModel: Model<User>,
    @InjectModel(Resume.name) private resumeModel: Model<Resume>,
    @InjectModel(JobMatch.name) private jobMatchModel: Model<JobMatch>,
    @InjectModel(SupportTicket.name)
    private supportTicketModel: Model<SupportTicket>,
    private queueService: QueueService,
  ) {}

  async onModuleInit() {
    this.queueService.registerDailyCleanupProcessor(async () => {
      await this.cleanupOldJobsAuto();
    });
  }

  // --- Document counts ---
  async getCollectionCounts() {
    const [
      externalBoardJobs,
      pendingConfirmations,
      pendingDigests,
      jobs,
      applications,
      closedJobs,
      expiredExternalJobs,
    ] = await Promise.all([
      this.externalBoardJobModel.countDocuments(),
      this.pendingConfirmationModel.countDocuments(),
      this.pendingDigestModel.countDocuments({ sent: false }),
      this.jobModel.countDocuments(),
      this.applicationModel.countDocuments(),
      this.jobModel.countDocuments({ isClosed: true }),
      this.externalBoardJobModel.countDocuments({
        expiresAt: { $lt: new Date() },
      }),
    ]);

    return {
      externalBoardJobs,
      pendingConfirmations,
      pendingDigests,
      tier1to3Jobs: jobs,
      applications, // shown as read-only info, never exposed with a delete action
      closedTier1to3Jobs: closedJobs,
      alreadyExpiredExternalJobs: expiredExternalJobs,
    };
  }

  async getAnalytics() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const totalUsers = await this.userModel.countDocuments();
    const applicationsToday = await this.applicationModel.countDocuments({
      createdAt: { $gte: today },
    });
    const totalApplicationsAllTime =
      await this.applicationModel.countDocuments();

    const applications = await this.applicationModel
      .find({ createdAt: { $gte: today } })
      .exec();
    const totalApps = applications.length;
    const successApps = applications.filter(
      (a) => a.status === 'Applied',
    ).length;
    const failedApps = applications.filter((a) => a.status === 'Failed').length;

    // Tokens burned per user
    const tokenAgg = await this.apiLogModel.aggregate([
      {
        $match: { userId: { $exists: true, $ne: null } },
      },
      {
        $group: {
          _id: '$userId',
          promptTokens: { $sum: '$tokens.prompt' },
          completionTokens: { $sum: '$tokens.completion' },
          totalTokens: { $sum: '$tokens.total' },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: 'clerkId',
          as: 'user',
        },
      },
      {
        $unwind: { path: '$user', preserveNullAndEmptyArrays: true },
      },
      {
        $project: {
          userId: '$_id',
          email: '$user.email',
          totalTokens: 1,
          promptTokens: 1,
          completionTokens: 1,
        },
      },
    ]);

    return {
      totalUsers,
      globalApplicationsToday: applicationsToday,
      totalApplicationsAllTime,
      autoApplySuccessRate: totalApps > 0 ? (successApps / totalApps) * 100 : 0,
      applicationsSuccess: successApps,
      applicationsFailed: failedApps,
      tokenUsagePerUser: tokenAgg,
    };
  }

  // --- Real storage size per collection ---
  async getStorageStats() {
    const db = this.connection.db!;

    const dbCollections = await db.listCollections().toArray();

    // collStats.count is an approximate/stats-based value on some MongoDB
    // deployments and can lag after bulk deletes. Use live model counts for
    // collections managed by this API.
    const liveModels = [
      this.externalBoardJobModel,
      this.pendingConfirmationModel,
      this.pendingDigestModel,
      this.jobModel,
      this.applicationModel,
      this.crawlLogModel,
      this.apiLogModel,
      this.userModel,
      this.resumeModel,
    ];
    const liveCounts = new Map(
      await Promise.all(
        liveModels.map(
          async (model) =>
            [
              model.collection.name,
              await model.countDocuments().exec(),
            ] as const,
        ),
      ),
    );

    const perCollection = await Promise.all(
      dbCollections.map(async (collInfo) => {
        const name = collInfo.name;
        try {
          const stat = await db.command({ collStats: name });
          return {
            key: name,
            collection: name,
            documentCount: liveCounts.get(name) ?? stat.count,
            storageSizeMB: +((stat.storageSize || 0) / (1024 * 1024)).toFixed(
              2,
            ),
            dataSizeMB: +((stat.size || 0) / (1024 * 1024)).toFixed(2),
            avgDocSizeKB: +((stat.avgObjSize || 0) / 1024).toFixed(2),
            indexSizeMB: +((stat.totalIndexSize || 0) / (1024 * 1024)).toFixed(
              2,
            ),
          };
        } catch {
          // Collection may not exist yet or no perms - skip gracefully
          return {
            key: name,
            collection: name,
            documentCount: 0,
            storageSizeMB: 0,
            dataSizeMB: 0,
            avgDocSizeKB: 0,
            indexSizeMB: 0,
          };
        }
      }),
    );

    // Sort collections alphabetically to mirror MongoDB Atlas
    perCollection.sort((a, b) => a.collection.localeCompare(b.collection));

    let dbStats: any = { dataSize: 0, storageSize: 0, indexSize: 0 };
    try {
      dbStats = await db.command({ dbStats: 1 });
    } catch {
      // Fallback safely on Atlas tiers restricting dbStats
    }

    return {
      collections: perCollection,
      totalDataSizeMB: +((dbStats.dataSize || 0) / (1024 * 1024)).toFixed(2),
      totalStorageSizeMB: +((dbStats.storageSize || 0) / (1024 * 1024)).toFixed(
        2,
      ),
      totalIndexSizeMB: +((dbStats.indexSize || 0) / (1024 * 1024)).toFixed(2),
    };
  }

  // --- Bulk cleanup ---
  async forceExpireExternalBoardJobs() {
    const twelveDaysAgo = new Date(Date.now() - 12 * 24 * 60 * 60 * 1000);
    const result = await this.externalBoardJobModel.deleteMany({
      $or: [
        { expiresAt: { $lt: new Date() } },
        { createdAt: { $lt: twelveDaysAgo } },
      ],
    });
    return { deletedCount: result.deletedCount };
  }

  async clearStalePendingConfirmations(olderThanHours: number) {
    const cutoff = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
    const result = await this.pendingConfirmationModel.deleteMany({
      createdAt: { $lt: cutoff },
    });
    return { deletedCount: result.deletedCount };
  }

  async clearSentDigests() {
    const result = await this.pendingDigestModel.deleteMany({ sent: true });
    return { deletedCount: result.deletedCount };
  }

  async clearClosedJobs(olderThanDays: number) {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
    const result = await this.jobModel.deleteMany({
      isClosed: true,
      updatedAt: { $lt: cutoff },
    });
    return { deletedCount: result.deletedCount };
  }

  async purgeCompanyJobs(companySlug: string) {
    const result = await this.jobModel.deleteMany({ companySlug });
    return { deletedCount: result.deletedCount };
  }

  // --- Purge Tier 4 by platform ---
  async purgeBySourcePlatform(platform: 'LinkedIn' | 'Indeed' | 'Naukri') {
    const result = await this.externalBoardJobModel.deleteMany({
      sourcePlatform: platform,
    });
    return { deletedCount: result.deletedCount };
  }

  // --- Wipe all jobs across both tables ---
  async purgeAllJobs(source?: string) {
    if (source === 'tier1-3') {
      const result = await this.jobModel.deleteMany({});
      return { deletedCount: result.deletedCount || 0 };
    } else if (source === 'external-board') {
      const result = await this.externalBoardJobModel.deleteMany({});
      return { deletedCount: result.deletedCount || 0 };
    } else {
      const [result, extResult] = await Promise.all([
        this.jobModel.deleteMany({}),
        this.externalBoardJobModel.deleteMany({}),
      ]);
      return {
        deletedCount:
          (result.deletedCount || 0) + (extResult.deletedCount || 0),
      };
    }
  }

  async cleanupOldJobsAuto() {
    console.log('[AdminDbService] Running daily job cleanup task...');
    const cutoff = new Date(Date.now() - 12 * 24 * 60 * 60 * 1000); // 12 days ago

    // Get all jobs that are either >12 days old OR closed
    const staleJobs = await this.jobModel
      .find(
        {
          $or: [
            { postedDate: { $lt: cutoff } },
            { createdAt: { $lt: cutoff } },
            { isClosed: true },
          ],
        },
        { _id: 1 },
      )
      .lean();

    const staleExtJobs = await this.externalBoardJobModel
      .find(
        {
          createdAt: { $lt: cutoff },
        },
        { _id: 1 },
      )
      .lean();

    const jobIds = staleJobs.map((j) => j._id.toString());
    const extJobIds = staleExtJobs.map((j) => j._id.toString());

    // Filter out jobs (both internal and external-board) that have been applied to
    const appliedApps = await this.applicationModel
      .find(
        {
          $or: [
            { jobId: { $in: jobIds } },
            { externalBoardJobId: { $in: extJobIds } },
          ],
        },
        { jobId: 1, externalBoardJobId: 1 },
      )
      .lean();

    const appliedJobIds = new Set<string>();
    for (const a of appliedApps) {
      if (a.jobId) appliedJobIds.add(a.jobId.toString());
      if (a.externalBoardJobId)
        appliedJobIds.add(a.externalBoardJobId.toString());
    }

    const jobsToDelete = jobIds.filter((id) => !appliedJobIds.has(id));
    const extJobsToDelete = extJobIds.filter((id) => !appliedJobIds.has(id));

    let deleted = 0;
    if (jobsToDelete.length > 0) {
      const res = await this.jobModel.deleteMany({
        _id: { $in: jobsToDelete },
      });
      deleted += res.deletedCount || 0;
    }
    if (extJobsToDelete.length > 0) {
      const res = await this.externalBoardJobModel.deleteMany({
        _id: { $in: extJobsToDelete },
      });
      deleted += res.deletedCount || 0;
    }

    console.log(
      `[AdminDbService] Cleanup finished. Deleted ${deleted} stale jobs. preserved ${appliedJobIds.size} applied jobs.`,
    );
    return deleted;
  }

  // --- Browse & individual delete ---
  async browseJobs(
    search: string,
    source: 'tier1-3' | 'external-board',
    page: number,
  ) {
    const model = (
      source === 'external-board' ? this.externalBoardJobModel : this.jobModel
    ) as Model<any>;
    const safeSearch = search
      ? search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      : '';
    const query = safeSearch
      ? {
          $or: [
            { title: { $regex: safeSearch, $options: 'i' } },
            { company: { $regex: safeSearch, $options: 'i' } },
          ],
        }
      : {};

    const pageSize = 25;
    const [results, total] = await Promise.all([
      model
        .find(query)
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .sort({ createdAt: -1 })
        .exec(),
      model.countDocuments(query),
    ]);

    return { results, total, page, pageSize };
  }

  async deleteOneJob(id: string, source: 'tier1-3' | 'external-board') {
    const model = (
      source === 'external-board' ? this.externalBoardJobModel : this.jobModel
    ) as Model<any>;
    await model.findByIdAndDelete(id);
    return { success: true };
  }

  async getScraperStats() {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [logs, apiCalls, totalSavedJobs] = await Promise.all([
      this.crawlLogModel.find().sort({ startTime: -1 }).limit(30).exec(),
      this.apiLogModel.find({ timestamp: { $gte: todayStart } }).exec(),
      this.jobModel.countDocuments(),
    ]);

    const apiStatsMap: {
      [service: string]: { success: number; failed: number };
    } = {
      JSEARCH: { success: 0, failed: 0 },
      ADZUNA: { success: 0, failed: 0 },
      Gemini: { success: 0, failed: 0 },
      Anthropic: { success: 0, failed: 0 },
      Groq: { success: 0, failed: 0 },
    };

    for (const log of apiCalls) {
      const srv = log.service.toUpperCase();
      let targetKey = log.service;
      if (srv === 'JSEARCH') targetKey = 'JSEARCH';
      else if (srv === 'ADZUNA') targetKey = 'ADZUNA';
      else if (srv.includes('GEMINI')) targetKey = 'Gemini';
      else if (srv.includes('CLAUDE') || srv.includes('ANTHROPIC'))
        targetKey = 'Anthropic';
      else if (srv.includes('GROQ')) targetKey = 'Groq';

      if (!apiStatsMap[targetKey]) {
        apiStatsMap[targetKey] = { success: 0, failed: 0 };
      }
      if (log.status === 'success') {
        apiStatsMap[targetKey].success++;
      } else {
        apiStatsMap[targetKey].failed++;
      }
    }

    return {
      crawlLogs: logs,
      apiStats: apiStatsMap,
      totalSavedJobs,
    };
  }

  private getSnapshotModels(): Model<any>[] {
    return [
      this.applicationModel,
      this.jobModel,
      this.userModel,
      this.resumeModel,
      this.jobMatchModel,
      this.externalBoardJobModel,
      this.pendingConfirmationModel,
      this.pendingDigestModel,
      this.supportTicketModel,
    ];
  }

  async createSnapshot() {
    for (const model of this.getSnapshotModels()) {
      await model.aggregate([
        { $match: {} },
        { $out: `${model.collection.name}_snapshot` },
      ]);
    }
    return {
      success: true,
      message: 'Database snapshot created successfully across all collections.',
    };
  }

  async rollbackSnapshot() {
    const db = this.applicationModel.db.db;
    if (!db) {
      throw new BadRequestException('Database connection not available.');
    }

    const coreSnapNames = [
      `${this.applicationModel.collection.name}_snapshot`,
      `${this.jobModel.collection.name}_snapshot`,
      `${this.userModel.collection.name}_snapshot`,
    ];

    const allModels = this.getSnapshotModels();
    const allSnapNames = allModels.map((m) => `${m.collection.name}_snapshot`);

    const existingSnaps = await db
      .listCollections({
        name: { $in: allSnapNames },
      })
      .toArray();
    const existingSet = new Set(existingSnaps.map((c) => c.name));

    if (!coreSnapNames.every((name) => existingSet.has(name))) {
      throw new BadRequestException(
        'Incomplete or missing snapshot in the database. Please create a new snapshot first.',
      );
    }

    for (const model of allModels) {
      const snapName = `${model.collection.name}_snapshot`;
      if (existingSet.has(snapName)) {
        await db
          .collection(snapName)
          .aggregate([{ $match: {} }, { $out: model.collection.name }])
          .toArray();
      }
    }

    return {
      success: true,
      message: 'Database rolled back to snapshot successfully.',
    };
  }

  async triggerScraper() {
    await this.queueService.addGlobalCrawlJob();
    return {
      success: true,
      message: 'Scraper background run triggered successfully.',
    };
  }

  async triggerDigest() {
    await this.queueService.addGlobalDigestJob();
    return {
      success: true,
      message: 'Global digest dispatch triggered successfully.',
    };
  }
}
