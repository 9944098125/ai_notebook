import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Asset, AssetSchema } from '../assets/schemas/asset.schema';
import { AuthModule } from '../auth/auth.module';
import { Notebook, NotebookSchema } from '../notebooks/schemas/notebook.schema';
import { PageObject, PageObjectSchema } from '../page-objects/schemas/page-object.schema';
import { NotebookPage, NotebookPageSchema } from '../pages/schemas/notebook-page.schema';
import { Topic, TopicSchema } from '../topics/schemas/topic.schema';
import { UsersModule } from '../users/users.module';
import { RecentSearch, RecentSearchSchema } from './schemas/recent-search.schema';
import { SearchProjection, SearchProjectionSchema } from './schemas/search-projection.schema';
import { SearchController } from './search.controller';
import { SearchIndexingService } from './search-indexing.service';
import { SearchService } from './search.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SearchProjection.name, schema: SearchProjectionSchema },
      { name: RecentSearch.name, schema: RecentSearchSchema },
      { name: Topic.name, schema: TopicSchema },
      { name: Notebook.name, schema: NotebookSchema },
      { name: NotebookPage.name, schema: NotebookPageSchema },
      { name: PageObject.name, schema: PageObjectSchema },
      { name: Asset.name, schema: AssetSchema },
    ]),
    forwardRef(() => AuthModule),
    forwardRef(() => UsersModule),
  ],
  controllers: [SearchController],
  providers: [SearchIndexingService, SearchService],
  exports: [SearchIndexingService, SearchService],
})
export class SearchModule {}
