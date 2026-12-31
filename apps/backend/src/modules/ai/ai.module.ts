import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { OpenAiAudioModule } from '../../integrations/openai/openai-audio.module';
import { OpenRouterModule } from '../../integrations/openrouter/openrouter.module';
import { AuthModule } from '../auth/auth.module';
import { NotebooksModule } from '../notebooks/notebooks.module';
import { Notebook, NotebookSchema } from '../notebooks/schemas/notebook.schema';
import { PageObject, PageObjectSchema } from '../page-objects/schemas/page-object.schema';
import { NotebookPage, NotebookPageSchema } from '../pages/schemas/notebook-page.schema';
import { SearchModule } from '../search/search.module';
import { Topic, TopicSchema } from '../topics/schemas/topic.schema';
import { TopicsModule } from '../topics/topics.module';
import { UsersModule } from '../users/users.module';
import { AiContextService } from './ai-context.service';
import { AiPlansService } from './ai-plans.service';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiActionPlan, AiActionPlanSchema } from './schemas/ai-action-plan.schema';
import { AiConversation, AiConversationSchema } from './schemas/ai-conversation.schema';
import { AiMessage, AiMessageSchema } from './schemas/ai-message.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AiConversation.name, schema: AiConversationSchema },
      { name: AiMessage.name, schema: AiMessageSchema },
      { name: AiActionPlan.name, schema: AiActionPlanSchema },
      { name: Topic.name, schema: TopicSchema },
      { name: Notebook.name, schema: NotebookSchema },
      { name: NotebookPage.name, schema: NotebookPageSchema },
      { name: PageObject.name, schema: PageObjectSchema },
    ]),
    OpenRouterModule,
    OpenAiAudioModule,
    forwardRef(() => UsersModule),
    forwardRef(() => AuthModule),
    forwardRef(() => TopicsModule),
    forwardRef(() => NotebooksModule),
    forwardRef(() => SearchModule),
  ],
  controllers: [AiController],
  providers: [AiContextService, AiPlansService, AiService],
  exports: [AiService],
})
export class AiModule {}
