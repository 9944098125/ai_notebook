import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AuthModule } from '../auth/auth.module';
import { NotebooksModule } from '../notebooks/notebooks.module';
import { SearchModule } from '../search/search.module';
import { UsersModule } from '../users/users.module';
import { Topic, TopicSchema } from './schemas/topic.schema';
import { TopicsController } from './topics.controller';
import { TopicsService } from './topics.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Topic.name, schema: TopicSchema }]),
    forwardRef(() => UsersModule),
    forwardRef(() => AuthModule),
    forwardRef(() => NotebooksModule),
    forwardRef(() => SearchModule),
  ],
  controllers: [TopicsController],
  providers: [TopicsService],
  exports: [TopicsService],
})
export class TopicsModule {}
