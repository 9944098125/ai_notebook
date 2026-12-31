import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { AssetsModule } from '../assets/assets.module';
import { AuthModule } from '../auth/auth.module';
import { PagesModule } from '../pages/pages.module';
import { SearchModule } from '../search/search.module';
import { Topic, TopicSchema } from '../topics/schemas/topic.schema';
import { TopicsModule } from '../topics/topics.module';
import { UsersModule } from '../users/users.module';
import { NotebooksController } from './notebooks.controller';
import { NotebooksService } from './notebooks.service';
import { Notebook, NotebookSchema } from './schemas/notebook.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Notebook.name, schema: NotebookSchema },
      { name: Topic.name, schema: TopicSchema },
    ]),
    forwardRef(() => UsersModule),
    forwardRef(() => AuthModule),
    forwardRef(() => TopicsModule),
    forwardRef(() => PagesModule),
    forwardRef(() => AssetsModule),
    forwardRef(() => SearchModule),
  ],
  controllers: [NotebooksController],
  providers: [NotebooksService],
  exports: [NotebooksService],
})
export class NotebooksModule {}
