import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AiMessage, AiMessageSchema } from '../ai/schemas/ai-message.schema';
import { Asset, AssetSchema } from '../assets/schemas/asset.schema';
import { AuthModule } from '../auth/auth.module';
import { Notebook, NotebookSchema } from '../notebooks/schemas/notebook.schema';
import { NotebookPage, NotebookPageSchema } from '../pages/schemas/notebook-page.schema';
import { PageVersion, PageVersionSchema } from '../pages/schemas/page-version.schema';
import { Topic, TopicSchema } from '../topics/schemas/topic.schema';
import { UsersModule } from '../users/users.module';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Topic.name, schema: TopicSchema },
      { name: Notebook.name, schema: NotebookSchema },
      { name: NotebookPage.name, schema: NotebookPageSchema },
      { name: PageVersion.name, schema: PageVersionSchema },
      { name: Asset.name, schema: AssetSchema },
      { name: AiMessage.name, schema: AiMessageSchema },
    ]),
    forwardRef(() => AuthModule),
    forwardRef(() => UsersModule),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
