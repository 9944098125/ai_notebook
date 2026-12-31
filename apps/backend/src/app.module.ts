import { Module } from '@nestjs/common';

import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { CloudinaryModule } from './integrations/cloudinary/cloudinary.module';
import { MailModule } from './integrations/mail/mail.module';
import { OpenAiAudioModule } from './integrations/openai/openai-audio.module';
import { OpenRouterModule } from './integrations/openrouter/openrouter.module';
import { AiModule } from './modules/ai/ai.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AssetsModule } from './modules/assets/assets.module';
import { AuthModule } from './modules/auth/auth.module';
import { HandwritingModule } from './modules/handwriting/handwriting.module';
import { NotebooksModule } from './modules/notebooks/notebooks.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PageObjectsModule } from './modules/page-objects/page-objects.module';
import { PagesModule } from './modules/pages/pages.module';
import { ReusableBlocksModule } from './modules/reusable-blocks/reusable-blocks.module';
import { SearchModule } from './modules/search/search.module';
import { TopicsModule } from './modules/topics/topics.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    MailModule,
    CloudinaryModule,
    OpenRouterModule,
    OpenAiAudioModule,
    HealthModule,
    AssetsModule,
    UsersModule,
    AuthModule,
    TopicsModule,
    NotebooksModule,
    PagesModule,
    PageObjectsModule,
    HandwritingModule,
    ReusableBlocksModule,
    SearchModule,
    AiModule,
    NotificationsModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
